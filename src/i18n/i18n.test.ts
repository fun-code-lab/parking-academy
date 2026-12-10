import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import ts from 'typescript';
import { afterEach, expect, it, vi } from 'vitest';
import es from './es.json';
import en from './en.json';
import { getLanguage, onLanguageChange, setLanguage, t } from './i18n';

afterEach(() => {
  setLanguage('es');
});

it('es.json and en.json have identical key sets', () => {
  expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  for (const key of Object.keys(es) as (keyof typeof es)[]) {
    expect(es[key].trim()).not.toBe('');
    expect(en[key].trim()).not.toBe('');
    expect(es[key].match(/\{\w+\}/g) ?? []).toEqual(
      en[key].match(/\{\w+\}/g) ?? [],
    );
    expect(es[key]).not.toMatch(/[\uFFFD?]/);
  }
});

it('defaults to Spanish and switches to English and back', () => {
  expect(getLanguage()).toBe('es');
  expect(t('pause')).toBe('Pausar');
  setLanguage('en');
  expect(getLanguage()).toBe('en');
  expect(t('pause')).toBe('Pause');
  setLanguage('es');
  expect(t('pause')).toBe('Pausar');
});

it('interpolates parameters', () => {
  for (const language of ['es', 'en']) {
    setLanguage(language);
    expect(t('diag.late', { distance: 1.5 })).toContain('1.5 m');
    expect(t('speedValue', { speed: 0, unit: 'km/h' })).toBe('0 km/h');
    expect(t('timerValue', { minutes: '01', seconds: '02' })).toBe('01:02');
    expect(t('diag.collision.forward', { obstacle: '$&{distance}' })).toContain(
      '$&{distance}',
    );
    expect(t('diag.late')).toContain('{distance}');
    expect(t('diag.late', { unrelated: 1 })).toContain('{distance}');
    expect(t('diag.collision.forward', { obstacle: '' })).not.toContain(
      '{obstacle}',
    );
  }
});

it('missing key falls back to the key itself', () => {
  for (const language of ['es', 'en']) {
    setLanguage(language);
    for (const key of ['missing.key', 'toString', '__proto__', ''])
      expect(t(key)).toBe(key);
  }
});

it('falls back to Spanish for an absent English translation', () => {
  const original = Object.getOwnPropertyDescriptor(en, 'pause');
  expect(original).toBeDefined();
  try {
    Reflect.deleteProperty(en, 'pause');
    setLanguage('en');
    expect(t('pause')).toBe(es.pause);
  } finally {
    if (original) Object.defineProperty(en, 'pause', original);
  }
});

it('uses Spanish for unsupported languages', () => {
  setLanguage('en');
  setLanguage('fr');
  expect(getLanguage()).toBe('es');
  expect(t('restart')).toBe(es.restart);
});

it('notifies listeners only on changes and supports unsubscribe', () => {
  const listener = vi.fn();
  const unsubscribe = onLanguageChange(listener);
  try {
    setLanguage('es');
    expect(listener).not.toHaveBeenCalled();
    setLanguage('en');
    setLanguage('en');
    expect(listener).toHaveBeenCalledExactlyOnceWith('en');
    unsubscribe();
    unsubscribe();
    setLanguage('es');
    expect(listener).toHaveBeenCalledTimes(1);
  } finally {
    unsubscribe();
  }
});

function hardCodedAssignments(source: string): string[] {
  const file = ts.createSourceFile(
    'ui.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const violations: string[] = [];
  const literalText = (node: ts.Node): boolean => {
    if (ts.isStringLiteralLike(node)) return node.text.trim().length > 0;
    if (ts.isTemplateExpression(node))
      return (
        node.head.text.trim().length > 0 ||
        node.templateSpans.some(
          (span) =>
            span.literal.text.trim().length > 0 || literalText(span.expression),
        )
      );
    if (ts.isBinaryExpression(node))
      return literalText(node.left) || literalText(node.right);
    if (ts.isParenthesizedExpression(node)) return literalText(node.expression);
    if (ts.isConditionalExpression(node))
      return literalText(node.whenTrue) || literalText(node.whenFalse);
    return false;
  };
  const visit = (node: ts.Node): void => {
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      const target = node.left;
      const property = ts.isPropertyAccessExpression(target)
        ? target.name.text
        : ts.isElementAccessExpression(target) &&
            ts.isStringLiteral(target.argumentExpression)
          ? target.argumentExpression.text
          : '';
      if (
        ['textContent', 'innerText'].includes(property) &&
        literalText(node.right)
      )
        violations.push(node.getText(file));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return violations;
}

it('detects hard-coded direct, concatenated and template UI text', () => {
  expect(hardCodedAssignments('a.textContent = "Pause";')).toHaveLength(1);
  expect(
    hardCodedAssignments("a['innerText'] = `Speed: ${value}`;"),
  ).toHaveLength(1);
  expect(hardCodedAssignments('a.innerText = value + " km/h";')).toHaveLength(
    1,
  );
  expect(hardCodedAssignments('a.textContent = t("pause");')).toEqual([]);
});

it('no hard-coded user-visible strings in src/ui', () => {
  const root = fileURLToPath(new URL('../ui/', import.meta.url));
  const scan = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) scan(path);
      else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts'))
        expect(hardCodedAssignments(readFileSync(path, 'utf8')), path).toEqual(
          [],
        );
    }
  };
  scan(root);
});
