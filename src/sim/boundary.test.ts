import { readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';

const root = fileURLToPath(new URL('.', import.meta.url));
const harnessFile = fileURLToPath(import.meta.url);
const harnessImports = new Set([
  'node:fs',
  'node:path',
  'node:url',
  'typescript',
  'vitest',
]);

function filesIn(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory()
      ? filesIn(path)
      : path.endsWith('.ts')
        ? [path]
        : [];
  });
}

it('sim modules import nothing outside src/sim', () => {
  const violations: string[] = [];

  for (const file of filesIn(root)) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const check = (node: ts.Node): void => {
      let specifier: ts.Node | undefined;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        specifier = node.moduleSpecifier;
      } else if (
        ts.isImportEqualsDeclaration(node) &&
        ts.isExternalModuleReference(node.moduleReference)
      ) {
        specifier = node.moduleReference.expression;
      } else if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) &&
            node.expression.text === 'require'))
      ) {
        specifier = node.arguments[0];
      } else if (
        ts.isImportTypeNode(node) &&
        ts.isLiteralTypeNode(node.argument)
      ) {
        specifier = node.argument.literal;
      }

      if (specifier) {
        if (!ts.isStringLiteralLike(specifier)) {
          violations.push(`${relative(root, file)}: non-literal import`);
        } else {
          const name = specifier.text;
          const target = relative(root, resolve(dirname(file), name));
          const internal =
            name.startsWith('.') &&
            target !== '..' &&
            !target.startsWith(`..${sep}`) &&
            !resolve(dirname(file), name).startsWith(`${sep}${sep}`);
          if (
            !internal &&
            !(file === harnessFile && harnessImports.has(name))
          ) {
            violations.push(`${relative(root, file)}: ${name}`);
          }
        }
      }
      ts.forEachChild(node, check);
    };
    check(source);
  }

  expect(violations).toEqual([]);
});
