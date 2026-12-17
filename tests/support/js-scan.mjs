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
// regex. Braces are classified as statement blocks or expressions, including class bodies
// (declaration vs expression), labelled / switch-case blocks, and template `${}` expressions;
// `for await (...)` keeps its control-flow paren. (R-ART-12, R-DEVX-15, R-DEVX-18, R-ART-15)
const space = ch => (ch === '\n' ? '\n' : ' ');
const CONTROL_KEYWORDS = /^(if|while|for|with|switch|catch)$/;
const REGEX_WORDS = /^(return|throw|case|delete|void|typeof|instanceof|in|of|new|yield|await|else|do)$/;
const BLOCK_PREFIX_WORDS = /^(else|do|try|finally|catch)$/;

export function scanJs(source) {
  let code = '';
  let noComments = '';
  let i = 0;

  // Token state shared by template `${...}` recursive scans.
  let last = ''; // '', 'value', 'op', 'word'
  let lastWord = '';
  let lastPunct = '';
  let pendingControl = false; // the previous word was if/while/for/with/switch/catch (or for await)
  let colonBlockNext = false; // a label / case colon directly before a statement block `{`
  let classPending = null; // { depth, decl } while reading a class header before its body `{`
  let groupDepth = 0; // open `(` + `[`
  const ctx = [{ type: 'root', ternary: 0 }]; // open parens/brackets/braces, with per-level ternary count

  const emit = s => { code += s; noComments += s; };
  const literal = s => { for (const ch of s) { code += space(ch); noComments += ch; } };
  const blank = s => { for (const ch of s) { code += space(ch); noComments += space(ch); } };
  const regexOk = () => last === '' || last === 'op' || (last === 'word' && REGEX_WORDS.test(lastWord));
  const isProperty = () => lastPunct === '.' || lastPunct === '?.';

  function scan(stopDepth) {
    while (i < source.length) {
      const c = source[i], c2 = source[i + 1];

      // The `}` that closes a template `${...}` expression: the caller consumes its `{` side.
      if (stopDepth !== null && c === '}' && ctx.length === stopDepth) {
        literal('}');
        i++;
        return;
      }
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
      if (c === "'" || c === '"') {
        const q = c; literal(q); i++;
        while (i < source.length) {
          if (source[i] === '\\') { literal(source.slice(i, i + 2)); i += 2; continue; }
          if (source[i] === q) { literal(q); i++; break; }
          literal(source[i]); i++;
        }
        last = 'value'; lastWord = ''; lastPunct = ''; colonBlockNext = false;
        continue;
      }
      if (c === '`') {
        literal('`'); i++;
        while (i < source.length) {
          if (source[i] === '\\') { literal(source.slice(i, i + 2)); i += 2; continue; }
          if (source[i] === '`') { literal('`'); i++; break; }
          if (source[i] === '$' && source[i + 1] === '{') {
            literal('${'); i += 2;
            scan(ctx.length);
            continue;
          }
          literal(source[i]); i++;
        }
        last = 'value'; lastWord = ''; lastPunct = ''; colonBlockNext = false;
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
        last = 'value'; lastWord = ''; lastPunct = ''; colonBlockNext = false;
        continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        let w = '';
        while (i < source.length && /[\w$]/.test(source[i])) { w += source[i]; emit(source[i]); i++; }
        const prop = isProperty();
        if (!prop && w === 'class') {
          const top = ctx[ctx.length - 1];
          const keyPos = (lastPunct === '{' || lastPunct === ',' || lastPunct === ';') &&
            top.type === 'brace' && top.bodyKind === 'expr';
          if (!keyPos) {
            const decl = last === '' ||
              (last === 'op' && (lastPunct === ';' || lastPunct === '{' || lastPunct === '}')) ||
              (last === 'word' && /^(export|default|else)$/.test(lastWord));
            classPending = { depth: groupDepth, decl };
          }
        }
        if (pendingControl && !prop && w === 'await') {
          // `for await (...)`: keep the control-flow flag through `await`.
        } else {
          pendingControl = !prop && CONTROL_KEYWORDS.test(w);
        }
        last = 'word'; lastWord = w; lastPunct = ''; colonBlockNext = false;
        continue;
      }
      if (/[0-9]/.test(c)) {
        while (i < source.length && /[\w.]/.test(source[i])) { emit(source[i]); i++; }
        last = 'value'; lastWord = ''; lastPunct = ''; colonBlockNext = false;
        continue;
      }
      if ((c === '+' || c === '-') && c2 === c) {
        emit(c + c2); i += 2;
        last = (last === 'value' || last === 'word') ? 'value' : 'op'; lastWord = ''; lastPunct = c + c2; colonBlockNext = false;
        continue;
      }
      if (c === '=' && c2 === '>') {
        emit('=>'); i += 2;
        last = 'op'; lastWord = ''; lastPunct = '=>'; colonBlockNext = false;
        continue;
      }
      if (c === '.' && c2 === '.' && source[i + 2] === '.') {
        emit('...'); i += 3;
        last = 'op'; lastWord = ''; lastPunct = '...'; colonBlockNext = false;
        continue;
      }
      if (c === '?' && c2 === '.' && !/[0-9]/.test(source[i + 2] || '')) {
        emit('?.'); i += 2;
        last = 'op'; lastWord = ''; lastPunct = '?.'; colonBlockNext = false;
        continue;
      }
      if (c === '?' && c2 === '?') {
        emit('??'); i += 2;
        last = 'op'; lastWord = ''; lastPunct = '??'; colonBlockNext = false;
        continue;
      }
      if (c === '?') {
        emit('?'); i++;
        ctx[ctx.length - 1].ternary++;
        last = 'op'; lastWord = ''; lastPunct = '?'; colonBlockNext = false;
        continue;
      }
      if (c === ':') {
        emit(':'); i++;
        const top = ctx[ctx.length - 1];
        let labelColon = false;
        if (top.ternary > 0) top.ternary--;
        else if (top.type === 'brace' && top.bodyKind === 'expr') { /* object property / key colon */ }
        else labelColon = true; // label or switch `case` / `default` colon
        colonBlockNext = labelColon;
        if (classPending && groupDepth === classPending.depth) classPending = null;
        last = 'op'; lastWord = ''; lastPunct = ':';
        continue;
      }
      if (c === '(') {
        const control = pendingControl;
        pendingControl = false;
        ctx.push({ type: 'paren', control, ternary: 0 });
        groupDepth++;
        emit('('); i++;
        last = 'op'; lastWord = ''; lastPunct = '('; colonBlockNext = false;
        continue;
      }
      if (c === ')') {
        const t = ctx.length > 1 && ctx[ctx.length - 1].type === 'paren' ? ctx.pop() : null;
        const control = !!(t && t.control);
        groupDepth = Math.max(0, groupDepth - 1);
        if (classPending && groupDepth < classPending.depth) classPending = null;
        emit(')'); i++;
        // After an if/while/for/with/switch/catch condition `/` starts a regex statement; after a
        // call it divides. Control-flow `)` also opens a statement block.
        last = control ? 'op' : 'value'; lastWord = ''; lastPunct = ')'; colonBlockNext = false;
        continue;
      }
      if (c === '[') {
        ctx.push({ type: 'bracket', ternary: 0 });
        groupDepth++;
        emit('['); i++;
        last = 'op'; lastWord = ''; lastPunct = '['; colonBlockNext = false;
        continue;
      }
      if (c === ']') {
        if (ctx.length > 1 && ctx[ctx.length - 1].type === 'bracket') ctx.pop();
        groupDepth = Math.max(0, groupDepth - 1);
        if (classPending && groupDepth < classPending.depth) classPending = null;
        emit(']'); i++;
        last = 'value'; lastWord = ''; lastPunct = ']'; colonBlockNext = false;
        continue;
      }
      if (c === '{') {
        let kind;
        if (classPending && groupDepth === classPending.depth) {
          kind = classPending.decl ? 'block' : 'expr';
          classPending = null;
        } else if (colonBlockNext) {
          kind = 'block';
        } else if (last === '' ||
          lastPunct === ';' || lastPunct === '{' || lastPunct === ')' || lastPunct === '=>' ||
          (lastPunct === '}' && last === 'op') ||
          (last === 'word' && BLOCK_PREFIX_WORDS.test(lastWord))) {
          kind = 'block';
        } else {
          kind = 'expr';
        }
        pendingControl = false;
        colonBlockNext = false;
        ctx.push({ type: 'brace', bodyKind: kind, ternary: 0 });
        emit('{'); i++;
        last = 'op'; lastWord = ''; lastPunct = '{';
        continue;
      }
      if (c === '}') {
        const t = ctx.length > 1 && ctx[ctx.length - 1].type === 'brace' ? ctx.pop() : null;
        const kind = t ? t.bodyKind : 'block';
        if (classPending && groupDepth <= classPending.depth) classPending = null;
        emit('}'); i++;
        // A closed statement block can be followed by a regex; an object literal is a value.
        last = kind === 'block' ? 'op' : 'value'; lastWord = ''; lastPunct = '}'; colonBlockNext = false;
        continue;
      }
      if (/\s/.test(c)) { emit(c); i++; continue; }
      // Punctuation and operators: `;` and `,` end a class header that turned out to be a key;
      // every other operator expects an expression next.
      if (c === ';' || c === ',') {
        if (classPending && groupDepth === classPending.depth) classPending = null;
      }
      emit(c); i++;
      last = 'op'; lastWord = ''; lastPunct = c; colonBlockNext = false;
    }
  }

  scan(null);
  return { code, noComments };
}

export function stripCode(source) { return scanJs(source).code; }
export function stripComments(source) { return scanJs(source).noComments; }
