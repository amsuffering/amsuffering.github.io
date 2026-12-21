// A port of the scanner, parser and AstPrinter in github.com/amsuffering/compiler.
// Nodes also carry the source column of their token so the page can draw them in place.
const KEYWORDS = ['and', 'class', 'else', 'false', 'for', 'fun', 'if', 'nil', 'or', 'print', 'return', 'super', 'this', 'true', 'var', 'while'];

function parseLox(source) {
  const errors = [];
  const tokens = [];
  let line = 1;
  let current = 0;

  function report(line, where, message) {
    errors.push(`[line ${line}] Error${where}: ${message}`);
  }

  while (current < source.length) {
    const start = current;
    const add = (type, value) => tokens.push({ type, value, line, start, lexeme: source.slice(start, current) });
    const char = source[current++];
    if (' \r\t'.includes(char)) continue;
    if (char === '\n') line++;
    else if ('(){},.-+;*'.includes(char)) add(char);
    else if ('!=<>'.includes(char)) {
      if (source[current] === '=') current++;
      add(source.slice(start, current));
    } else if (char === '/') {
      if (source[current] === '/') while (current < source.length && source[current] !== '\n') current++;
      else add('/');
    } else if (char === '"') {
      while (current < source.length && source[current] !== '"') if (source[current++] === '\n') line++;
      if (current === source.length) report(line, '', 'Unterminated string.');
      else {
        current++;
        add('literal', source.slice(start + 1, current - 1));
      }
    } else if (/[0-9]/.test(char)) {
      current = start + source.slice(start).match(/^\d+(\.\d+)?/)[0].length;
      add('literal', formatDouble(Number(source.slice(start, current))));
    } else if (/[A-Za-z_]/.test(char)) {
      current = start + source.slice(start).match(/^\w+/)[0].length;
      const word = source.slice(start, current);
      if (['true', 'false', 'nil'].includes(word)) add('literal', word);
      else add(KEYWORDS.includes(word) ? word : 'identifier');
    } else report(line, '', 'Unexpected Character.');
  }
  tokens.push({ type: 'end', line, start: source.length });

  let next = 0;
  const match = (...types) => types.includes(tokens[next].type) && tokens[next++];

  function fail(message) {
    const token = tokens[next];
    report(token.line, token.type === 'end' ? ' at end' : ` at '${token.lexeme}'`, message);
    throw new SyntaxError(message);
  }

  function binary(operand, ...operators) {
    return () => {
      let left = operand();
      for (let token; (token = match(...operators));) left = { label: token.lexeme, token, children: [left, operand()] };
      return left;
    };
  }

  function unary() {
    const token = match('!', '-');
    return token ? { label: token.lexeme, token, children: [unary()] } : primary();
  }

  function primary() {
    let token = match('literal');
    if (token) return { label: token.value, token, children: [] };
    token = match('(');
    if (!token) fail('Expect expression.');
    const inner = expression();
    if (!match(')')) fail("Expect ')' after expression.");
    return { label: 'group', token, children: [inner] };
  }

  const factor = binary(unary, '/', '*');
  const term = binary(factor, '-', '+');
  const comparison = binary(term, '>', '>=', '<', '<=');
  const expression = binary(comparison, '!=', '==');

  let tree;
  try {
    tree = expression();
    if (tokens[next].type !== 'end') fail('Expect end of expression.');
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
  }
  return errors.length ? { errors } : { tree, errors };
}

function formatDouble(value) {
  if (value >= 1e21) return `${BigInt(value)}.0`; // toFixed switches to exponents here
  return value.toFixed(6).replace(/0+$/, '').replace(/\.$/, '.0');
}

function printLox({ label, children }) {
  return children.length ? `(${label} ${children.map(printLox).join(' ')})` : label;
}
