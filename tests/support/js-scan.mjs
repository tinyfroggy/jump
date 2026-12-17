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
// regex. Property/private names after `.`/`?.`/`#` are values, never keywords; `of` is a keyword
// only as the for-of operator (`for (const x of /re/)`), and `yield`/`await` only inside a
// generator/async function, so bare identifiers named `of`/`yield`/`await` divide. Braces are
// tracked with the context that opened them (statement block, object literal, function/arrow/
// class body or method in statement or expression position, template interpolation), so a
// function expression or object literal closes as a value while a declaration/statement block
// closes as a statement; a `=>` block is a value only when the arrow itself is in expression
// position. Template literals keep their own `${...}` stack level with fresh expression state.
// Concise arrow bodies (`async () => await /re/`) count as their arrow's function until a `,`,
// `;`, closing bracket, ternary `:` or a new statement after a line break; a method keeps its
// async/generator modifiers across a private, string, number or computed name; module code reads
// `await`/`yield` as keywords everywhere.
// (R-ART-12, R-ART-15, R-ART-17, R-DEVX-15, R-DEVX-18, R-DEVX-21, R-DEVX-27, R-ANIM-20,
// R-GAMEPLAY-13, R-PLAY-15, R-ART-25, R-DEVX-29, R-GAMEPLAY-16)
const space = ch => (ch === '\n' ? '\n' : ' ');
const CONTROL_KEYWORDS = /^(if|while|for|with|switch|catch)$/;
const REGEX_WORDS = /^(return|throw|case|delete|void|typeof|instanceof|in|new|else|do|default)$/;
// ECMAScript line terminators: a line comment ends at any of them, and they count as the line
// break after an arrow block (R-ART-25, R-DEVX-29).
const LINE_TERMINATOR = /[\n\r\u2028\u2029]/;
// Words that never finish a binding/expression, so an `of` directly after one is not a for-of
// operator (`for (const of of xs)` has its first `of` after `const` as a binding name).
const NON_VALUE_WORD = /^(return|throw|case|delete|void|typeof|instanceof|in|new|yield|await|else|do|const|let|var|async|class|function|extends|import|export|default|if|while|for|with|switch|catch|try|finally)$/;
const BLOCK_PREFIX_WORDS = /^(else|do|try|finally|catch)$/;
const KEY_MODIFIERS = /^(static|get|set|async)$/;

function newState() {
  return {
    last: '', // '', 'value', 'op', 'word'
    lastWord: '',
    lastPunct: '',
    pendingControl: false, // the previous word was if/while/for/with/switch/catch (or for await)
    pendingControlWord: '', // which control keyword opened the pending paren (for for-of tracking)
    lastWordRegex: false, // the last word was a keyword/operator that expects an expression (`/` regex)
    colonBlockNext: false, // a label / case colon directly before a statement `{`
    pendingClasses: [], // { depth, decl } while reading a class header before its body `{`
    funcPending: null, // { decl, async, generator } between `function` and its parameter `(`
    pendingBody: null, // { kind, async, generator } waiting for the function/method body `{`
    pendingArrow: null, // { stmtStart, async } between `=>` and a block body `{`
    pendingMethod: null, // { async, generator } modifiers before a method name in a class/object body
    methodNameReady: null, // { async, generator } method name seen, waiting for its `(`
    stmtStart: true, // the next token may begin a statement (used for arrow body position)
    lastParenStmtStart: false, // the last `)` closed a paren opened at statement start
    lastParenAsync: false, // the last `)` closed a paren whose prefix was `async`
    lastWordStmtStart: false, // the last word token started at statement start
    lastWordDeclPrefix: false, // the last word was `async` in declaration position
    lastWordAfterAsync: false, // the last word directly followed the word `async` (e.g. `async x =>`)
    closedArrowBlock: false, // the `}` in lastPunct closed an arrow's block body (R-PLAY-15)
    closedArrowAt: -1, // source index just after that `}`
    hashMember: null, // a `#` began a private member key: the method flags its name carries
  };
}

// opts.module: true reads the source as an ES module (`await`/`yield` are always keywords, so
// top-level `await /re/` is a regex), false as a classic script (outside an async function or
// generator they are plain identifiers). Left out, a source with module syntax (a top-level
// `import`/`export` statement) is read as a module (R-GAMEPLAY-16).
export function scanJs(source, opts = {}) {
  if (opts.module === undefined) {
    const first = scanSource(source, false);
    return first.moduleSyntax && first.contextWords ? scanSource(source, true) : first;
  }
  return scanSource(source, !!opts.module);
}

function scanSource(source, moduleMode) {
  let moduleSyntax = false; // a top-level import/export statement was seen
  let contextWords = false; // an await/yield whose reading depends on the source type was seen
  let code = '';
  let noComments = '';
  let i = 0;

  let st = newState();
  let groupDepth = 0; // open `(` + `[` (braces do not change call/header nesting)
  const ctx = [{ type: 'root', ternary: 0 }]; // open parens/brackets/braces/template `${}`, with ternary depth
  // Concise arrow bodies (`async () => await /re/`): { depth, async, ternary } where depth is the
  // ctx length when the body began. A body ends at a `,`/`;` at its own depth, a `:` that closes a
  // `?` opened before it, or when its enclosing frame closes.
  const concise = [];
  let lineBreak = false; // a line terminator since the last significant token (for ASI)
  const endConcise = () => { while (concise.length && concise[concise.length - 1].depth > ctx.length) concise.pop(); };

  const emit = s => { code += s; noComments += s; };
  const literal = s => { for (const ch of s) { code += space(ch); noComments += ch; } };
  const blank = s => { for (const ch of s) { code += space(ch); noComments += space(ch); } };
  const top = () => ctx[ctx.length - 1];
  // The innermost function around the current token: a function/method/arrow block body, or a
  // concise arrow body (which belongs inside every frame opened at or after its depth).
  const currentFunc = () => {
    let b = concise.length - 1;
    for (let k = ctx.length; k >= 1; k--) {
      if (b >= 0 && concise[b].depth === k) return { async: concise[b].async, generator: false };
      while (b >= 0 && concise[b].depth >= k) b--;
      const frame = ctx[k - 1];
      if (frame.type === 'brace' && frame.funcInfo) return frame.funcInfo;
    }
    return null;
  };
  const regexOk = () => st.last === '' || st.last === 'op' ||
    (st.last === 'word' && st.lastWordRegex) ||
    (st.lastPunct === '}' && st.closedArrowBlock && LINE_TERMINATOR.test(source.slice(st.closedArrowAt, i)));
  // Inside a class body or object literal, at the start of a member key (or after its modifiers),
  // the async/generator flags a method named next would get; null elsewhere.
  const keyBodyFrame = () => {
    const frame = top();
    return frame.type === 'brace' &&
      (frame.openKind === 'object' || frame.openKind === 'class-decl' || frame.openKind === 'class-expr');
  };
  const memberKeyFlags = () => {
    if (!keyBodyFrame()) return null;
    const atStart = st.lastPunct === '{' || st.lastPunct === ',' || st.lastPunct === ';' ||
      (st.lastPunct === '}' && st.last === 'op');
    if (st.pendingMethod === null && !atStart) return null;
    return { async: !!(st.pendingMethod && st.pendingMethod.async), generator: !!(st.pendingMethod && st.pendingMethod.generator) };
  };
  // A name after `.`, `?.` or `#` is always a property/private name, never a keyword: `/` after
  // it divides (`obj.of / 2`, `this.#return / 2`).
  const isProperty = () => st.lastPunct === '.' || st.lastPunct === '?.' || st.lastPunct === '#';
  // Look past whitespace/comments to see whether a method name is followed by its `(` (so a
  // modifier keyword like `async` followed by `(` is a method named `async`, not an async method).
  const nextSignificant = from => {
    let k = from;
    while (k < source.length) {
      if (/\s/.test(source[k])) { k++; continue; }
      if (source[k] === '/' && source[k + 1] === '/') { while (k < source.length && source[k] !== '\n') k++; continue; }
      if (source[k] === '/' && source[k + 1] === '*') {
        k += 2;
        while (k < source.length && !(source[k] === '*' && source[k + 1] === '/')) k++;
        k += 2;
        continue;
      }
      break;
    }
    return source[k] || '';
  };
  const setValue = () => {
    st.last = 'value'; st.lastWord = ''; st.lastPunct = ''; st.lastWordRegex = false;
    st.pendingMethod = null; st.methodNameReady = null; st.lastWordAfterAsync = false;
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
    owner.last = 'value'; owner.lastWord = ''; owner.lastPunct = ''; owner.lastWordRegex = false;
    owner.colonBlockNext = false; owner.pendingControl = false;
    owner.pendingBody = null; owner.pendingArrow = null; owner.funcPending = null;
    owner.pendingMethod = null; owner.methodNameReady = null; owner.lastWordAfterAsync = false;
    owner.stmtStart = false; owner.lastWordStmtStart = false; owner.lastWordDeclPrefix = false;
  }

  function scanCode() {
    while (i < source.length) {
      const c = source[i], c2 = source[i + 1];

      if (c === '/' && c2 === '/') {
        while (i < source.length && !LINE_TERMINATOR.test(source[i])) { blank(source[i]); i++; }
        continue;
      }
      if (c === '/' && c2 === '*') {
        blank('/*'); i += 2;
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) { if (LINE_TERMINATOR.test(source[i])) lineBreak = true; blank(source[i]); i++; }
        if (i < source.length) { blank('*/'); i += 2; }
        continue;
      }
      if (/\s/.test(c)) { if (LINE_TERMINATOR.test(c)) lineBreak = true; emit(c); i++; continue; }

      // The `}` that closes a template `${...}` expression returns to the template content.
      if (c === '}' && top().type === 'template-brace') {
        literal('}'); i++; ctx.pop(); endConcise();
        return;
      }

      // A method name may also be private (`#m`), a string, a number or computed (`[k]`): the
      // flags its modifiers set are carried across that name to its `(` (R-ART-25, R-DEVX-29).
      const keyFlags = memberKeyFlags();
      const brokeLine = lineBreak; lineBreak = false;
      // Only a method's `*`, `(`, or name word continues a method header; any other token
      // (operator, comma, colon, literal) ends it.
      if (!(c === '*' || c === '(' || /[A-Za-z_$]/.test(c))) {
        st.pendingMethod = null;
        st.methodNameReady = null;
      }

      // Pending brace openers only survive comments/whitespace; any other token consumes/clears.
      const pendingBody = st.pendingBody; st.pendingBody = null;
      const pendingArrow = st.pendingArrow; st.pendingArrow = null;
      // An arrow whose body is not a block has a concise body that starts with this token.
      if (pendingArrow && c !== '{') {
        concise.push({ depth: ctx.length, async: pendingArrow.async, ternary: top().ternary });
      }

      if (c === "'" || c === '"') {
        const q = c; literal(q); i++;
        while (i < source.length) {
          if (source[i] === '\\') { literal(source.slice(i, i + 2)); i += 2; continue; }
          if (source[i] === q) { literal(q); i++; break; }
          literal(source[i]); i++;
        }
        setValue();
        if (keyFlags) st.methodNameReady = keyFlags;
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
          else if (LINE_TERMINATOR.test(r)) break;
          literal(r); i++;
        }
        while (i < source.length && /[a-z]/i.test(source[i])) { literal(source[i]); i++; }
        setValue();
        continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        // A word on a new line after a finished expression starts a new statement (ASI), which
        // ends any concise arrow body at this depth: `() => 1\n yield /re/` yields in the outer
        // generator. (`in`/`instanceof` continue the expression.)
        const valueBefore = st.last === 'value' ||
          (st.last === 'word' && !st.lastWordRegex && !NON_VALUE_WORD.test(st.lastWord));
        if (brokeLine && valueBefore && !/^(in|instanceof)\b/.test(source.slice(i, i + 11))) {
          while (concise.length && concise[concise.length - 1].depth === ctx.length) concise.pop();
        }
        const prop = isProperty();
        const privateKey = st.lastPunct === '#' ? st.hashMember : null;
        st.hashMember = null;
        const atStmtStart = st.stmtStart;
        const afterAsync = st.last === 'word' && st.lastWord === 'async';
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
        // `of` is only an operator-like keyword in a `for (... of ...)` head, between the
        // binding/left-hand side (which ends in a value) and the right-hand expression. A bare
        // variable named `of` (`const of = 4; of / 2`), a nested/earlier clause `for (let of = 4;
        // of / 2; of++)` and the right-hand side's own `of` variable (`for (const x of of / 2)`)
        // are ordinary identifiers, so `/` after them divides.
        const forOf = keyword && w === 'of' && frame.type === 'paren' &&
          frame.controlling === 'for' && !frame.sawSemi && !frame.forOfSeen &&
          (st.last === 'value' || (st.last === 'word' && !NON_VALUE_WORD.test(st.lastWord)));
        if (forOf) frame.forOfSeen = true;
        // `yield` only expects an expression inside a generator function; `await` inside an
        // async function. Outside such a function they are contextual identifiers (sloppy-script
        // `var yield = 4; yield / 2`, `var await = 4; await / 2`).
        const fn = currentFunc();
        const arrowAsyncExpr = !!(pendingArrow && pendingArrow.async);
        // In a module both are reserved words, so they are always keywords there.
        const contextualRegex = (w === 'yield' && (moduleMode || !!(fn && fn.generator))) ||
          (w === 'await' && (moduleMode || !!(fn && fn.async) || arrowAsyncExpr));
        if (keyword && (w === 'await' || w === 'yield') && !contextualRegex) contextWords = true;
        // A top-level import/export statement (not `import(...)` / `import.meta`) means module code.
        if (keyword && ctx.length === 1 && (w === 'export' || (w === 'import' && !/[(.]/.test(nextSignificant(i))))) moduleSyntax = true;
        const regexWord = keyword && (REGEX_WORDS.test(w) || forOf || contextualRegex);
        if (keyword && w === 'class') {
          st.pendingClasses.push({ depth: groupDepth, decl: boundary });
        } else if (keyword && w === 'function') {
          st.funcPending = { decl: boundary, async: afterAsync, generator: false };
        }
        const controlWord = keyword && CONTROL_KEYWORDS.test(w);
        if (!(st.pendingControl && keyword && w === 'await')) {
          st.pendingControl = controlWord;
          st.pendingControlWord = controlWord ? w : '';
        }
        // Class/Object method header: modifiers (`async`, `get`, `set`, `static`) may precede
        // the method name; the name waits for its `(`.
        const memberStart = inKeyBody && !prop && (
          st.lastPunct === '{' || st.lastPunct === ',' || st.lastPunct === ';' ||
          (st.lastPunct === '}' && st.last === 'op') || st.pendingMethod !== null);
        if (memberStart) {
          const modifierWord = /^(static|get|set|async)$/.test(w);
          const beforeParen = nextSignificant(i) === '(';
          if (modifierWord && !beforeParen) {
            st.pendingMethod = {
              async: w === 'async' || !!(st.pendingMethod && st.pendingMethod.async),
              generator: !!(st.pendingMethod && st.pendingMethod.generator),
            };
            st.methodNameReady = null;
          } else {
            st.methodNameReady = {
              async: !!(st.pendingMethod && st.pendingMethod.async),
              generator: !!(st.pendingMethod && st.pendingMethod.generator),
            };
            st.pendingMethod = null;
          }
        } else if (privateKey) {
          st.pendingMethod = null;
          st.methodNameReady = privateKey;
        } else {
          st.pendingMethod = null;
          st.methodNameReady = null;
        }
        st.lastWordDeclPrefix = keyword && w === 'async' ? boundary : false;
        st.lastWordStmtStart = atStmtStart && !prop;
        st.stmtStart = keyword && w === 'async' && atStmtStart; // keep for `async () =>` / `async x =>`
        st.last = prop ? 'value' : 'word';
        st.lastWord = w;
        st.lastWordRegex = regexWord;
        st.lastWordAfterAsync = afterAsync && !prop;
        st.lastPunct = '';
        st.colonBlockNext = false;
        continue;
      }
      if (/[0-9]/.test(c)) {
        while (i < source.length && /[\w.]/.test(source[i])) { emit(source[i]); i++; }
        setValue();
        if (keyFlags) st.methodNameReady = keyFlags;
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
        const arrowAsync = st.lastPunct === ')' ? st.lastParenAsync
          : (st.last === 'word' && st.lastWordAfterAsync);
        emit('=>'); i += 2;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '=>'; st.colonBlockNext = false; st.pendingControl = false;
        st.pendingArrow = { stmtStart: arrowStmtStart, async: arrowAsync };
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        st.lastWordRegex = false; st.lastWordAfterAsync = false;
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
        if (frame.ternary > 0) {
          frame.ternary--;
          while (concise.length && concise[concise.length - 1].depth === ctx.length && concise[concise.length - 1].ternary > frame.ternary) concise.pop();
        } else if (frame.type === 'brace' && frame.bodyKind === 'expr') { /* object property / key colon */ }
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
        const frame = top();
        const inKeyBody = frame.type === 'brace' &&
          (frame.openKind === 'object' || frame.openKind === 'class-decl' || frame.openKind === 'class-expr');
        const method = inKeyBody && (st.methodNameReady || st.pendingMethod)
          ? {
              kind: 'block',
              async: !!(st.methodNameReady && st.methodNameReady.async),
              generator: !!(st.methodNameReady && st.methodNameReady.generator),
            }
          : null;
        st.pendingMethod = null;
        st.methodNameReady = null;
        const funcBody = st.funcPending
          ? {
              kind: st.funcPending.decl ? 'function-decl' : 'function-expr',
              async: st.funcPending.async,
              generator: st.funcPending.generator,
            }
          : method;
        st.funcPending = null;
        const asyncPrefix = st.last === 'word' && st.lastWord === 'async';
        const controlling = control ? st.pendingControlWord : '';
        st.pendingControlWord = '';
        ctx.push({
          type: 'paren', control, controlling, funcBody, asyncPrefix,
          stmtStartAtOpen: st.stmtStart, ternary: 0, sawSemi: false, forOfSeen: false,
        });
        groupDepth++;
        emit('('); i++;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '('; st.colonBlockNext = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        st.lastWordRegex = false; st.lastWordAfterAsync = false;
        continue;
      }
      if (c === ')') {
        const t = ctx.length > 1 && top().type === 'paren' ? ctx.pop() : null;
        endConcise();
        const control = !!(t && t.control);
        groupDepth = Math.max(0, groupDepth - 1);
        if (t && t.funcBody) st.pendingBody = t.funcBody;
        st.lastParenStmtStart = !!(t && t.stmtStartAtOpen);
        st.lastParenAsync = !!(t && t.asyncPrefix);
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
        ctx.push({ type: 'bracket', ternary: 0, methodKey: keyFlags });
        groupDepth++;
        emit('['); i++;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '['; st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = false; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        if (st.funcPending) st.funcPending = null;
        continue;
      }
      if (c === ']') {
        const t = ctx.length > 1 && top().type === 'bracket' ? ctx.pop() : null;
        endConcise();
        if (t && t.methodKey) st.methodNameReady = t.methodKey; // computed method name `[k](`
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
        let funcInfo = null;
        const classFrame = st.pendingClasses.length &&
          st.pendingClasses[st.pendingClasses.length - 1].depth === groupDepth;
        if (classFrame) {
          const pending = st.pendingClasses.pop();
          kind = pending.decl ? 'class-decl' : 'class-expr';
        } else if (pendingBody) {
          kind = pendingBody.kind;
          funcInfo = { async: pendingBody.async, generator: pendingBody.generator };
        } else if (pendingArrow) {
          kind = pendingArrow.stmtStart ? 'arrow-stmt' : 'arrow-expr';
          funcInfo = { async: pendingArrow.async, generator: false };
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
        ctx.push({ type: 'brace', openKind: kind, bodyKind, closesAsValue, funcInfo, ternary: 0 });
        emit('{'); i++;
        st.last = 'op'; st.lastWord = ''; st.lastPunct = '{';
        st.stmtStart = stmtBody; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        continue;
      }
      if (c === '}') {
        const t = ctx.length > 1 && top().type === 'brace' ? ctx.pop() : null;
        endConcise();
        const closesValue = t ? t.closesAsValue : false;
        emit('}'); i++;
        // A closed statement block can be followed by a regex; an object literal is a value.
        st.last = closesValue ? 'value' : 'op'; st.lastWord = ''; st.lastPunct = '}';
        // An arrow function with a block body is a whole AssignmentExpression: no operator can
        // follow it unparenthesized, so a `/` after its `}` on a later line (ASI) starts a regex
        // statement. On the same line it is a syntax error, left reading as division as before;
        // `(() => {}) / 2` ends in `)` and still divides (R-PLAY-15).
        st.closedArrowBlock = !!(t && t.openKind === 'arrow-expr');
        st.closedArrowAt = i;
        st.colonBlockNext = false; st.pendingControl = false;
        st.stmtStart = !closesValue; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
        continue;
      }
      // Punctuation and operators: `;` and `,` end a class header that turned out to be a key;
      // every other operator expects an expression next.
      if (c === ';' || c === ',') {
        clearCurrentClassPending();
        while (concise.length && concise[concise.length - 1].depth === ctx.length) concise.pop();
      }
      if (c === '#') st.hashMember = keyFlags;
      if (c === ';' && top().type === 'paren' && top().controlling === 'for') top().sawSemi = true;
      if (c === '*' && st.funcPending) st.funcPending.generator = true;
      if (c === '*') {
        const frame = top();
        const inKeyBody = frame.type === 'brace' &&
          (frame.openKind === 'object' || frame.openKind === 'class-decl' || frame.openKind === 'class-expr');
        const atMemberStart = st.lastPunct === '{' || st.lastPunct === ',' || st.lastPunct === ';' ||
          (st.lastPunct === '}' && st.last === 'op');
        if (inKeyBody && (st.pendingMethod !== null || atMemberStart)) {
          st.pendingMethod = { async: !!(st.pendingMethod && st.pendingMethod.async), generator: true };
        }
      }
      if (st.funcPending && c !== '*') st.funcPending = null;
      emit(c); i++;
      st.last = 'op'; st.lastWord = ''; st.lastPunct = c; st.colonBlockNext = false; st.pendingControl = false;
      st.stmtStart = c === ';'; st.lastWordStmtStart = false; st.lastWordDeclPrefix = false;
      st.lastWordRegex = false; st.lastWordAfterAsync = false;
    }
  }

  // A leading `#!...` line is a hashbang comment, not operators/regex.
  if (source.startsWith('#!')) {
    while (i < source.length && !LINE_TERMINATOR.test(source[i])) { blank(source[i]); i++; }
  }
  scanCode();
  return { code, noComments, moduleSyntax, contextWords };
}

export function stripCode(source) { return scanJs(source).code; }
export function stripComments(source) { return scanJs(source).noComments; }
