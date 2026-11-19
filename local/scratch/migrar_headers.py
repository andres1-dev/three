#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Migra los bloques `<div class="page-header ..."> ... </div>` de src/ al
componente PageHeader. Dry-run por defecto: imprime el reemplazo propuesto.
Uso:  python3 scratch/migrar_headers.py [--apply]
"""
import re, sys, glob, os

APPLY = "--apply" in sys.argv

def find_block(s, start):
    """Devuelve el fin (exclusivo) del <div> que empieza en `start`."""
    i = start
    depth = 0
    tag = re.compile(r'<div\b|</div>')
    first = True
    while True:
        m = tag.search(s, i)
        if not m:
            raise RuntimeError("div sin cerrar")
        if m.group(0).startswith('<div'):
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                return m.end()
        i = m.end()
        first = False

def match_close(s, start, tag):
    """Fin del elemento `tag` (sin anidamiento de sí mismo)."""
    open_re = re.compile(r'<%s\b' % tag)
    close_re = re.compile(r'</%s>' % tag)
    depth = 0
    i = start
    while True:
        o = open_re.search(s, i)
        c = close_re.search(s, i)
        if not c:
            raise RuntimeError("sin cierre de " + tag)
        if o and o.start() < c.start():
            depth += 1
            i = o.end()
        else:
            depth -= 1
            if depth == 0:
                return c.start(), c.end()
            i = c.end()

def attr(attrs, name):
    m = re.search(r'\b%s\s*=\s*"([^"]*)"' % name, attrs)
    return m.group(1) if m else ''

def unescape_tpl(text):
    """title="${expr}" -> expr ; texto plano -> 'texto'"""
    t = text.strip()
    if t.startswith('${') and t.endswith('}'):
        expr = t[2:-1].strip()
        m = re.match(r'^this\._escapeHtml\((.*)\)$', expr, re.S)
        if m:
            expr = m.group(1).strip()
        return expr
    if '${' in t:
        raise RuntimeError("title mixto no soportado: " + t)
    return "'" + t.replace('\\', '\\\\').replace("'", "\\'") + "'"

def dedent(block, base=0):
    lines = block.split('\n')
    nonempty = [l for l in lines if l.strip()]
    if not nonempty:
        return []
    cut = len(nonempty[0]) - len(nonempty[0].lstrip())
    out = []
    for l in lines:
        if not l.strip():
            continue
        out.append(l[cut:] if len(l) >= cut else l)
    return out

def props_block(props, indent):
    lines = []
    for k, v in props:
        if v is None:
            continue
        if isinstance(v, list):
            lines.append('%s%s: `' % (indent, k))
            for l in v:
                lines.append('%s    %s' % (indent, l))
            lines.append('%s`,' % indent)
        else:
            lines.append('%s%s: %s,' % (indent, k, v))
    return lines

def migrate(path, s, start):
    end = find_block(s, start)
    block = s[start:end]
    line_indent = s[:start].split('\n')[-1]
    open_tag_end = block.index('>') + 1
    root_attrs = block[block.index('<div') + 4:open_tag_end - 1]
    root_class = attr(root_attrs, 'class')
    inner = block[open_tag_end:block.rindex('</div>')]

    header_class = root_class.replace('page-header', '', 1).strip()

    # ── botón de volver ──
    back = None
    m = re.search(r'( *)<button\b([^>]*)>', inner)
    if m and 'icon-btn' in m.group(2):
        bstart = m.start()
        _, bend = match_close(inner, m.start() + len(m.group(1)), 'button')
        battrs = m.group(2)
        back = {
            'id': attr(battrs, 'id'),
            'label': attr(battrs, 'aria-label'),
            'className': attr(battrs, 'class'),
        }
        inner = inner[:bstart] + inner[bend:]
    elif m:
        raise RuntimeError("botón desconocido en header")

    # ── título ──
    title_tag = 'h1'
    use_raw = False
    tmatch = re.search(r'<h1\b([^>]*)>(.*?)</h1>', inner, re.S)
    if tmatch:
        tattrs, tinner = tmatch.group(1), tmatch.group(2)
        tstart, tend = tmatch.start(), tmatch.end()
    else:
        tmatch = re.search(r'<div\b([^>]*page-title[^>]*)>', inner)
        if not tmatch:
            raise RuntimeError("header sin título")
        _, tend = match_close(inner, tmatch.start(), 'div')
        tstart = tmatch.start()
        tattrs = tmatch.group(1)
        tinner = inner[inner.index('>', tmatch.start()) + 1:inner.rindex('</div>', tstart, tend)]
        title_tag = 'div'
        use_raw = True
    title_class = attr(tattrs, 'class').replace('page-title', '', 1).strip()
    title_id = attr(tattrs, 'id')
    if tinner.strip().startswith('<'):
        use_raw = True
    inner = inner[:tstart] + inner[tend:]

    # ── acciones ──
    rest = inner.strip()
    actions_class = 'header-actions'
    actions_lines = None
    if rest:
        am = re.match(r'<div\b([^>]*)>', rest)
        if am and 'actions' in attr(am.group(1), 'class'):
            actions_class = attr(am.group(1), 'class')
            astart = am.end()
            aend = len(rest) - len('</div>')
            actions_lines = dedent(rest[astart:aend], 0)
        else:
            actions_lines = dedent(rest, 0)

    # ── props ──
    props = []
    if use_raw:
        props.append(('titleHtml', None))  # rellenado abajo
    else:
        props.append(('title', unescape_tpl(tinner)))
    props = [p for p in props if p[1] is not None or p[0] == 'titleHtml']
    if use_raw:
        props = [('titleHtml', None)]
    if title_id:
        props.append(('titleId', "'%s'" % title_id))
    if title_class:
        props.append(('titleClass', "'%s'" % title_class))
    if title_tag != 'h1':
        props.append(('titleTag', "'%s'" % title_tag))
    if back:
        b = "{ label: '%s'" % back['label']
        if back['id']:
            b = "{ id: '%s', label: '%s'" % (back['id'], back['label'])
        if back['className'] != 'icon-btn back-btn':
            b += ", className: '%s'" % back['className']
        b += ' }'
        props.append(('back', b))
    if actions_lines:
        if actions_class != 'header-actions':
            props.append(('actionsClass', "'%s'" % actions_class))
        props.append(('actionsHtml', actions_lines))
    if header_class:
        props.append(('headerClass', "'%s'" % header_class))

    ind = line_indent + '    '
    out = ['${PageHeader.%s({' % ('htmlRaw' if use_raw else 'html')]
    if use_raw:
        out.append('%stitleHtml: `' % ind)
        for l in dedent(tinner, 0):
            out.append('%s    %s' % (ind, l))
        out.append('%s`,' % ind)
    for k, v in props:
        if k == 'titleHtml':
            continue
        if isinstance(v, list):
            out.append('%s%s: `' % (ind, k))
            for l in v:
                out.append('%s    %s' % (ind, l))
            out.append('%s`,' % ind)
        else:
            out.append('%s%s: %s,' % (ind, k, v))
    out.append('%s})}' % line_indent)
    new_line = ('\n' if start > 0 else '') .join([])  # noqa
    leading = '\n' if (start > 0 and s[start - 1] == '\n') else ''
    return (leading + '\n'.join(out)), start, end

def main():
    files = sorted(glob.glob("src/presentation/**/*.js", recursive=True))
    pat = re.compile(r'<div class="page-header[^"]*"')
    for f in files:
        if f.endswith('components/PageHeader.js'):
            continue
        s = open(f, encoding='utf-8').read()
        ms = list(pat.finditer(s))
        if not ms:
            continue
        # de atrás hacia adelante para no desplazar offsets
        new = s
        for m in reversed(ms):
            repl, a, b = migrate(f, new, m.start())
            print("\n===== %s:%d =====" % (f, new[:a].count('\n') + 1))
            print(repl)
            if APPLY:
                new = new[:a] + repl + new[b:]
        if APPLY:
            open(f, 'w', encoding='utf-8').write(new)

main()
