import { z, type ZodType } from 'zod';
import { appConfigSchema } from './schema.js';

export function exportJsonSchema(schema: ZodType = appConfigSchema): Record<string, unknown> {
  return z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
}

export function exportMarkdownDocs(schema: ZodType = appConfigSchema): string {
  const jsonSchema = exportJsonSchema(schema);
  const lines = [
    '# Configuration schema',
    '',
    'Generated from the ConfigForge Zod schema.',
    '',
    '| Key | Type | Default | Notes |',
    '| --- | --- | --- | --- |',
  ];

  walkSchema(jsonSchema, '', lines);
  lines.push('');
  return lines.join('\n');
}

function walkSchema(node: Record<string, unknown>, prefix: string, lines: string[]): void {
  const properties = node.properties;
  if (!properties || typeof properties !== 'object') {
    return;
  }

  for (const [key, raw] of Object.entries(properties as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') {
      continue;
    }
    const child = raw as Record<string, unknown>;
    const path = prefix ? `${prefix}.${key}` : key;
    if (child.type === 'object' || child.properties) {
      walkSchema(child, path, lines);
      continue;
    }
    const type = Array.isArray(child.type)
      ? child.type.join(' | ')
      : String(child.type ?? 'unknown');
    const fallback = child.default === undefined ? '' : JSON.stringify(child.default);
    const notes = describeNotes(child);
    lines.push(`| \`${path}\` | ${type} | ${fallback} | ${notes} |`);
  }
}

function describeNotes(node: Record<string, unknown>): string {
  const notes: string[] = [];
  if (Array.isArray(node.enum)) {
    notes.push(`one of ${node.enum.map((value) => `\`${String(value)}\``).join(', ')}`);
  }
  if (typeof node.minimum === 'number') {
    notes.push(`min ${node.minimum}`);
  }
  if (typeof node.maximum === 'number') {
    notes.push(`max ${node.maximum}`);
  }
  if (typeof node.minLength === 'number') {
    notes.push(`min length ${node.minLength}`);
  }
  return notes.join('; ');
}
