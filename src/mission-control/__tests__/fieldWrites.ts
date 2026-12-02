// ============================================================
// Where a source file writes a field (on the TypeScript parser), for
// activity-stamp-boundary.test.ts. It lives inside Mission Control because the
// module may not import from src/__tests__ (mission-control-isolation).
// ------------------------------------------------------------
// What counts as a write (writesOf): a property in an object literal, written
// out (`f: x`) or as a shorthand (`{ ...m, f }`); a class field, a constructor
// parameter property or a type member declaring it; a member on the left of any assignment operator (`=`,
// `??=`, `||=`, `+=` ...), of `++`/`--`, of a delete, of a destructuring
// assignment or of a for-in/of head, however it is reached (`m.f`, `m['f']`,
// `m[a ? 'f' : 'g']`, `m.f.length`, `m.f[0]`); a call of an array mutator on
// the member (`push`, `splice`, `pop`, `shift`, `unshift`, `sort`, `reverse`,
// `fill`, `copyWithin`, optional chaining included), for a field that is ever an
// array; and a rest-destructure that drops it. A read is not a write, the names
// in a destructuring assignment pattern included.
// Known gaps: an alias (`const list = m.f; list.push(x)`); a key held in a
// variable or returned by a call (`delete m[key]`); `Object.assign` with a
// source that is not a literal, and `Object.defineProperty`; an object rebuilt
// field by field that leaves the field out, which names nothing.
// ============================================================

import ts from 'typescript';

const MUTATORS = new Set(['push', 'splice', 'pop', 'shift', 'unshift', 'sort', 'reverse', 'fill', 'copyWithin']);

function unwrap(e: ts.Expression): ts.Expression {
    while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e) || ts.isTypeAssertionExpression(e)) e = e.expression;
    return e;
}

/** The strings a computed key can be: a literal, or the literal arms of `a ? 'f' : 'g'`, `k ?? 'f'`, `k || 'f'`. */
function literalKeys(e: ts.Expression): string[] {
    const k = unwrap(e);
    if (ts.isStringLiteralLike(k)) return [k.text];
    if (ts.isConditionalExpression(k)) return [...literalKeys(k.whenTrue), ...literalKeys(k.whenFalse)];
    if (ts.isBinaryExpression(k) && (k.operatorToken.kind === ts.SyntaxKind.BarBarToken || k.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)) {
        return [...literalKeys(k.left), ...literalKeys(k.right)];
    }
    return [];
}

/** The names a property or element access can reach: `.f`, `['f']`, `[a ? 'f' : 'g']`. */
function memberNames(e: ts.Node): string[] {
    if (ts.isPropertyAccessExpression(e)) return [e.name.text];
    return ts.isElementAccessExpression(e) ? literalKeys(e.argumentExpression) : [];
}

function keyNames(name: ts.PropertyName | ts.BindingName): string[] {
    if (ts.isComputedPropertyName(name)) return literalKeys(name.expression);
    return ts.isIdentifier(name) || ts.isStringLiteralLike(name) || ts.isNumericLiteral(name) ? [name.text] : [];
}

/** Whether `e` is the member `field` or goes through it: `m.f`, `m?.['f']!`, `m.f.length`, `m.f[0].savedAt`. */
function reaches(e: ts.Expression, field: string): boolean {
    let cur = unwrap(e);
    while (ts.isPropertyAccessExpression(cur) || ts.isElementAccessExpression(cur)) {
        if (memberNames(cur).includes(field)) return true;
        cur = unwrap(cur.expression);
    }
    return false;
}

/**
 * What an assignment (or a for-in/of head) stores into: the expression itself, or each member of a
 * destructuring pattern. The object literals that are patterns are collected in `patterns`: the names
 * in them are read from the source, not written.
 */
function targetsOf(e: ts.Expression, patterns: Set<ts.Node>): ts.Expression[] {
    const t = unwrap(e);
    if (ts.isArrayLiteralExpression(t)) return t.elements.flatMap(el => targetsOf(ts.isSpreadElement(el) ? el.expression : el, patterns));
    if (ts.isObjectLiteralExpression(t)) {
        patterns.add(t);
        return t.properties.flatMap(p => (ts.isPropertyAssignment(p) ? targetsOf(p.initializer, patterns) : ts.isSpreadAssignment(p) ? targetsOf(p.expression, patterns) : []));
    }
    return [t];
}

/** `const { f, ...rest } = m` (or `{ f: _, ...rest }`) copies `m` without `f`: a clear. */
function droppedByRest(el: ts.BindingElement, field: string): boolean {
    return ts.isObjectBindingPattern(el.parent) && el.dotDotDotToken === undefined
        && el.parent.elements.some(e => e.dotDotDotToken !== undefined)
        && keyNames(el.propertyName ?? el.name).includes(field);
}

/**
 * A property named `field`: written when it builds an object. In an assignment pattern it only reads,
 * unless a rest beside it copies the source without the field, which is a clear.
 */
function writesByName(p: ts.PropertyAssignment | ts.ShorthandPropertyAssignment, field: string, patterns: Set<ts.Node>): boolean {
    return keyNames(p.name).includes(field) && (!patterns.has(p.parent) || p.parent.properties.some(ts.isSpreadAssignment));
}

const isAssignment = (kind: ts.SyntaxKind) => kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;

/** The 1-based lines on which `field` is written in `file`, in any form (see the header). */
function writesOf(file: ts.SourceFile, field: string): number[] {
    const lines = new Set<number>();
    const hit = (n: ts.Node) => lines.add(file.getLineAndCharacterOfPosition(n.getStart(file)).line + 1);
    const writesTo = (target: ts.Expression) => { if (reaches(target, field)) hit(target); };
    // Filled by an assignment before the walk reaches the properties inside its left side.
    const patterns = new Set<ts.Node>();
    const stores = (e: ts.Expression) => targetsOf(e, patterns).forEach(writesTo);
    const visit = (node: ts.Node): void => {
        if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) { if (writesByName(node, field, patterns)) hit(node); }
        else if ((ts.isPropertySignature(node) || ts.isPropertyDeclaration(node) || ts.isParameterPropertyDeclaration(node, node.parent)) && keyNames(node.name).includes(field)) hit(node);
        else if (ts.isBindingElement(node) && droppedByRest(node, field)) hit(node);
        else if (ts.isBinaryExpression(node) && isAssignment(node.operatorToken.kind)) stores(node.left);
        else if (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) {
            if (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken) writesTo(node.operand);
        } else if (ts.isDeleteExpression(node)) writesTo(node.expression);
        else if ((ts.isForInStatement(node) || ts.isForOfStatement(node)) && !ts.isVariableDeclarationList(node.initializer)) stores(node.initializer);
        else if (ts.isCallExpression(node)) {
            const callee = unwrap(node.expression);
            if ((ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee)) && memberNames(callee).some(n => MUTATORS.has(n)) && reaches(callee.expression, field)) hit(node);
        }
        ts.forEachChild(node, visit);
    };
    visit(file);
    return [...lines].sort((a, b) => a - b);
}

/** The lines on which the source text `text`, a file called `name`, writes `field`. */
export function writeLines(text: string, name: string, field: string): number[] {
    if (!text.includes(field)) return [];
    const kind = name.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    return writesOf(ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, kind), field);
}
