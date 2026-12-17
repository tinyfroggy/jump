// Small JS lexer shared by source-level test guards (the unused-import scanner and the js/main.js
// hero-warm wiring check). It reads enough of JavaScript's grammar to tell comments, strings,
// template literals, regex literals and division apart without a parser dependency.
//
// scanJs(source) returns two strings with the same length as `source` (newlines preserved):
//   code       comments and the contents of string/template/regex literals blanked to spaces,
//              so identifier mentions in them are not mistaken for uses;
//   noComments comments blanked to spaces, everything else (including literals) kept, so a
//              source region can be located by a marker that contains a string literal and then
//              inspected in `code` at the same offsets.
//
// Regex vs division is decided from the previous significant token: after a value (identifier,
// literal, call `)`, `]`, expression `}`, postfix ++/--) `/` divides; after an operator or
// keyword that expects an expression, a control-flow `)`, or a statement block `}` it starts a
// regex. Property names after `.`/`?.` are values, never keywords. Braces are tracked with the
// context that opened them (statement block, object literal, function/arrow/class body in
// statement or expression position, template interpolation), so a function expression or object
// literal closes as a value while a declaration/statement block closes as a statement; a `=>`
// block is a value only when the arrow itself is in expression position. Template literals keep
// their own `${...}` stack level with fresh expression state. (R-ART-12, R-ART-15, R-ART-17,
// R-DEVX-15, R-DEVX-18, R-DEVX-21, R-ANIM-20, R-GAMEPLAY-13)
const space = ch => (ch === '\n' ? '\n' : ' ');
const CONTROL_KEYWORDS = /^(if|while|for|with|switch|catch)$/;
const REGEX_WORDS = /^(return|throw|case|delete|void|typeof|instanceof|in|of|new|yield|await|else|do)$/;
const BLOCK_PREFIX_WORDS = /^(else|do|try|finally|catch)$/;
const KEY_MODIFIERS = /^(static|get|set|async)$/;

function newState() {
  return {
    last: '', // '', 'value', 'op', 'word'
    lastWord: '',
    lastPunct: '',
    pendingControl: false, // the previous word was if/while/for/with/switch/catch (or for await)
    colonBlockNext: false, // a label / case colon directly before a statement `{`
    pendingClasses: [], // { depth, decl } while reading a class header before its body `{`
    funcPending: null, // { decl } between `function` and its parameter `(`
    pendingBody: null, // 'function-decl' | 'function-expr' waiting for the body `{`
    pendingArrow: null, // { stmtStart } between `=>` and a block body `{`
    stmtStart: true, // the next token may begin a statement (used for arrow body position)
    lastParenStmtStart: false, // the last `)` closed a paren opened at statement start
    lastWordStmtStart: false, // the last word token started at statement start
    lastWordDeclPrefix: false, // the last word was `async` in declaration position
  };
}

export function scanJs(source) {
  let code = '';
  let noComments = '';
  let i = 0;

  let st = newState();
  let groupDepth = 0; // open `(` + `[` (braces do not change call/header nesting)
  const ctx = [{ type: 'root', ternary: 0 }]; // open parens/brackets/braces/template `${}`, with ternary depth

  const emit = s => { code += s; noComments += s; };
  const literal = s => { for (const ch of s) { code += space(ch); noComments += ch; } };
  const blank = s => { for (const ch of s) { code += space(ch); noComments += space(ch); } };
  const top = () => ctx[ctx.length - 1];
  const regexOk = () => st.last === '' || st.last === 'op' ||
    (st.last === 'word' && REGEX_WORDS.test(st.lastWord));
  const isProperty = () => st.lastPunct === '.' || st.lastPunct === '?.';
  const setValue = () => {
    st.last = 'value'; st.lastWord = ''; st.lastPunct = '';
    st.colonBlockNext = false; st.pendingControl = false;
    st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
  };
  const pruneClasses = maxDepth => {
    if (st.pendingClasses.length) st.pendingClasses = st.pendingClasses.filter(p => p.depth <= maxDepth);
  };
  const clearCurrentClassPending = () => {
    if (st.pendingClasses.length) st.pendingClasses = st.pendingClasses.filter(p => p.depth < groupDepth);
  };

  function scanTemplate() {
    const owner = st;
    literal('`'); i++;
    while (i < source.length) {
      const ch = source[i];
      if (ch === '\\') { literal(source.slice(i, i + 2)); i += 2; continue; }
      if (ch === '`') { literal('`'); i++; break; }
      if (ch === '$' && source[i + 1] === '{') {
        literal('${'); i += 2;
        // Each substitution is an expression with fresh state; its `{` is a stack frame so
        // nested braces and nested templates balance before this substitution closes.
        ctx.push({ type: 'template-brace', ternary: 0 });
        const savedState = st;
        const savedGroupDepth = groupDepth;
        st = newState();
        st.last = 'op'; st.lastPunct = '${'; st.stmtStart = false;
        scanCode();
        st = savedState;
        groupDepth = savedGroupDepth;
        continue;
      }
      literal(ch); i++;
    }
    owner.last = 'value'; owner.lastWord = ''; owner.lastPunct = '';
    owner.colonBlockNext = false; owner.pendingControl = false;
    owner.pendingBody = null; owner.pendingArrow = null; owner.funcPending = null;
    owner.stmtStart = false; owner.lastWordStmtStart = false; owner.lastWordDeclPrefix = false;
  }

  function scanCode() {
    while (i < source.length) {
      const c = source[i], c2 = source[i + 1];

      if (c === '/' && c2 === '/') {
        while (i < source.length && source[i] !== '\n') { blank(source[i]); i++; }
        continue;
      }
      if (c === '/' && c2 === '*') {
        blank('/*'); i += 2;
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) { blank(source[i]); i++; }
        if (i < source.length) { blank('*/'); i += 2; }
        continue;
      }
      if (/\s/.test(c)) { emit(c); i++; continue; }

      // The `}` that closes a template `${...}` expression returns to the template content.
      if (c === '}' && top().type === 'template-brace') {
        literal('}'); i++; ctx.pop();
        return;
      }

      // Pending brace openers only survive comments/whitespace; any other token consumes/clears.
      const pendingBody = st.pendingBody; st.pendingBody = null;
      const pendingArrow = st.pendingArrow; st.pendingArrow = null;

      if (c === "'" || c === '"') {
        const q = c; literal(q); i++;
        while (i < source.length) {
          if (source[i] === '\\') { literal(source.slice(i, i + 2)); i += 2; continue; }
          if (source[i] === q) { literal(q); i++; break; }
          literal(source[i]); i++;
        }
        setValue();
        continue;
      }
      if (c === '`') {
        scanTemplate();
        continue;
      }
      if (c === '/' && regexOk()) {
        literal('/'); i++;
        let inClass = false;
        while (i < source.length) {
          const r = source[i];
          if (r === '\\') { literal(source.slice(i, i + 2)); i += 2; continue; }
          if (r === '[') inClass = true;
          else if (r === ']') inClass = false;
          else if (r === '/' && !inClass) { literal('/'); i++; break; }
          else if (r === '\n') break;
          literal(r); i++;
        }
        while (i < source.length && /[a-z]/i.test(source[i])) { literal(source[i]); i++; }
        setValue();
        continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        const prop = isProperty();
        const atStmtStart = st.stmtStart;
        const boundary = st.last === '' ||
          (st.last === 'op' && (st.lastPunct === ';' || st.lastPunct === '{' || st.lastPunct === '}')) ||
          (st.last === 'word' && /^(export|default|else)$/.test(st.lastWord)) ||
          (st.last === 'word' && st.lastWord === 'async' && st.lastWordDeclPrefix);
        let w = '';
        while (i < source.length && /[\w$]/.test(source[i])) { w += source[i]; emit(source[i]); i++; }
        const frame = top();
        const inKeyBody = frame.type === 'brace' &&
          (frame.openKind === 'object' || frame.openKind === 'class-decl' || frame.openKind === 'class-expr');
        const keyPos = !prop && inKeyBody && (
          st.lastPunct === '{' || st.lastPunct === ',' || st.lastPunct === ';' ||
          (st.lastPunct === '}' && st.last === 'op') ||
          (st.last === 'word' && KEY_MODIFIERS.test(st.lastWord)));
        const keyword = !prop && !keyPos;
        if (keyword && w === 'class') {
          st.pendingClasses.push({ depth: groupDepth, decl: boundary });
        } else if (keyword && w === 'function') {
          st.funcPending = { decl: boundary };
        }
        if (!(st.pendingControl && keyword && w === 'await')) {
          st.pendingControl = keyword && CONTROL_KEYWORDS.test(w);
        }
        st.lastWordDeclPrefix = keyword && w === 'async' ? boundary : false;
        st.lastWordStmtStart = atStmtStart && !prop;
        st.stmtStart = keyword && w === 'async' && atStmtStart; // keep for `async () =>` / `async x =>`
        st.last = prop ? 'value' : 'word';
        st.lastWord = w;
        st.lastPunct = '';
        st.colonBlockNext = false;
        continue;
      }
      if (/[0-9]/.test(c)) {
        while (i < source.length && /[\w.]/.test(source[i])) { emit(source[i]); i++; }
        setValue();
        continue;
      }
      if ((c === '+' || c === '-') && c2 === c) {
        const before = st.last;
        emit(c + c2); i += 2;
        st.last = (before === 'value' || before === 'word') ? 'value' : 'op';
        st.lastWord = ''; st.lastPunct = c + c2; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === '=' && c2 === '>') {
        let arrowStmtStart = false;
        if (st.lastPunct === ')') arrowStmtStart = st.lastParenStmtStart;
        else if (st.last === 'word') arrowStmtStart = st.lastWordStmtStart;
        emit('=>'); i += 2;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '=>'; st.colonBlockNext = false; st.pendingControl = false;
        st.pendingArrow = { stmtStart: arrowStmtStart };
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === '.' && c2 === '.' && source[i + 2] === '.') {
        emit('...'); i += 3;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '...'; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === '?' && c2 === '.' && !/[0-9]/.test(source[i + 2] || '')) {
        emit('?.'); i += 2;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '?.'; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === '?' && c2 === '?') {
        emit('??'); i += 2;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '??'; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === '?') {
        emit('?'); i++;
        top().ternary++;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '?'; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === ':') {
        emit(':'); i++;
        const frame = top();
        let labelColon = false;
        if (frame.ternary > 0) frame.ternary--;
        else if (frame.type === 'brace' && frame.bodyKind === 'expr') { /* object property / key colon */ }
        else labelColon = true; // label or switch `case` / `default` colon
        st.colonBlockNext = labelColon;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = ':';
        st.pendingControl = false; st.stmtStart = labelColon;
        st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === '(') {
        const control = st.pendingControl;
        st.pendingControl = false;
        const funcBody = st.funcPending
          ? (st.funcPending.decl ? 'function-decl' : 'function-expr')
          : null;
        st.funcPending = null;
        ctx.push({ type: 'paren', control, funcBody, stmtStartAtOpen: st.stmtStart, ternary: 0 });
        groupDepth++;
        emit('('); i++;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '('; st.colonBlockNext = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        continue;
      }
      if (c === ')') {
        const t = ctx.length > 1 && top().type === 'paren' ? ctx.pop() : null;
        const control = !!(t && t.control);
        groupDepth = Math.max(0, groupDepth - 1);
        if (t && t.funcBody) st.pendingBody = t.funcBody;
        st.lastParenStmtStart = !!(t && t.stmtStartAtOpen);
        pruneClasses(groupDepth);
        emit(')'); i++;
        // After an if/while/for/with/switch/catch condition `/` starts a regex statement; after a
        // call it divides. Control-flow `)` also opens a statement block.
        st.last = control ? 'op' : 'value'; st.lastWord = ''; st.lastPunct = ')';
        st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = control; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        continue;
      }
      if (c === '[') {
        ctx.push({ type: 'bracket', ternary: 0 });
        groupDepth++;
        emit('['); i++;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '['; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === ']') {
        if (ctx.length > 1 && top().type === 'bracket') ctx.pop();
        groupDepth = Math.max(0, groupDepth - 1);
        pruneClasses(groupDepth);
        emit(']'); i++;
        st.last = 'value'; st.lastWord = ''; st.lastPunct = ']'; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        continue;
      }
      if (c === '{') {
        const frame = top();
        let kind;
        const classFrame = st.pendingClasses.length &&
          st.pendingClasses[st.pendingClasses.length - 1].depth === groupDepth;
        if (classFrame) {
          const pending = st.pendingClasses.pop();
          kind = pending.decl ? 'class-decl' : 'class-expr';
        } else if (pendingBody) {
          kind = pendingBody;
        } else if (pendingArrow) {
          kind = pendingArrow.stmtStart ? 'arrow-stmt' : 'arrow-expr';
        } else if (frame.type === 'brace' &&
          (frame.openKind === 'class-decl' || frame.openKind === 'class-expr') &&
          st.last === 'word' && st.lastWord === 'static') {
          kind = 'block';
        } else if (st.colonBlockNext) {
          kind = 'block';
        } else if (st.last === '' ||
          st.lastPunct === ';' || st.lastPunct === '{' || st.lastPunct === ')' ||
          (st.lastPunct === '}' && st.last === 'op') ||
          (st.last === 'word' && BLOCK_PREFIX_WORDS.test(st.lastWord))) {
          kind = 'block';
        } else {
          kind = 'object';
        }
        const bodyKind = (kind === 'object' || kind === 'class-expr') ? 'expr' : 'block';
        const closesAsValue = kind === 'object' || kind === 'class-expr' ||
          kind === 'function-expr' || kind === 'arrow-expr';
        const stmtBody = !(kind === 'object' || kind === 'class-decl' || kind === 'class-expr');
        st.pendingControl = false;
        st.colonBlockNext = false;
        st.funcPending = null;
        ctx.push({ type: 'brace', openKind: kind, bodyKind, closesAsValue, ternary: 0 });
        emit('{'); i++;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '{';
        st.stmtStart = stmtBody; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        continue;
      }
      if (c === '}') {
        const t = ctx.length > 1 && top().type === 'brace' ? ctx.pop() : null;
        const closesValue = t ? t.closesAsValue : false;
        emit('}'); i++;
        // A closed statement block can be followed by a regex; an object literal is a value.
        st.last = closesValue ? 'value' : 'op'; st.lastWord = ''; st.lastPunct = '}';
        st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = !closesValue; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        continue;
      }
      // Punctuation and operators: `;` and `,` end a class header that turned out to be a key;
      // every other operator expects an expression next.
      if (c === ';' || c === ',') clearCurrentClassPending();
      if (st.funcPending && c !== '*') st.funcPending = null;
      emit(c); i++;
      st.last = 'op'; st.lastWord = ''; st.lastPunct = c; st.colonBlockNext = false; st.pendingControl = false;
      st.stmtStart = c === ';'; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
    }
  }

  // A leading `#!...` line is a hashbang comment, not operators/regex.
  if (source.startsWith('#!')) {
    while (i < source.length && source[i] !== '\n') { blank(source[i]); i++; }
  }
  scanCode();
  return { code, noComments };
}

export function stripCode(source) { return scanJs(source).code; }
export function stripComments(source) { return scanJs(source).noComments; }
