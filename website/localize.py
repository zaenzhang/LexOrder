"""Translate the original exported page without rebuilding its markup or motion."""
import ast
from html import escape, unescape
from html.parser import HTMLParser
import json
from pathlib import Path
import re

ROOT = Path(__file__).parent
CJK = re.compile(r'[\u3400-\u9fff]')
ATTRIBUTES = {'aria-label', 'alt', 'title', 'placeholder', 'content'}
ATTRIBUTE = re.compile(r'([\w:-]+)\s*=\s*([\"\'])(.*?)\2', re.S)
LITERAL = re.compile(r"'(?:\\.|[^'\\\r\n])*'|\"(?:\\.|[^\"\\\r\n])*\"")


class Translator(HTMLParser):
    def __init__(self, source, translations):
        super().__init__(convert_charrefs=False)
        self.source = source
        self.translations = translations
        self.offsets = [0]
        for line in source.splitlines(keepends=True):
            self.offsets.append(self.offsets[-1] + len(line))
        self.patches = []
        self.ignored = []
        self.used = set()

    def position(self):
        line, column = self.getpos()
        return self.offsets[line - 1] + column

    def translate(self, value):
        if not CJK.search(value):
            return value
        self.used.add(value)
        return self.translations[value]

    def handle_starttag(self, tag, attributes):
        if tag in ('script', 'style'):
            self.ignored.append(tag)
        raw = self.get_starttag_text()
        def attribute(match):
            name, quote, value = match.groups()
            if name.lower() not in ATTRIBUTES or not CJK.search(unescape(value)):
                return match.group()
            translated = escape(self.translate(unescape(value)), quote=True)
            return f'{name}={quote}{translated}{quote}'
        translated = ATTRIBUTE.sub(attribute, raw)
        if raw != translated:
            self.patches.append((self.position(), len(raw), translated))

    def handle_endtag(self, tag):
        if self.ignored and self.ignored[-1] == tag:
            self.ignored.pop()

    def handle_data(self, data):
        if self.ignored or not CJK.search(data):
            return
        value = data.strip()
        translated = self.translate(value)
        leading = data[:len(data) - len(data.lstrip())]
        trailing = data[len(data.rstrip()):]
        self.patches.append((self.position(), len(data), leading + escape(translated, quote=False) + trailing))

    def output(self):
        self.feed(self.source)
        result = self.source
        for start, length, replacement in sorted(self.patches, reverse=True):
            result = result[:start] + replacement + result[start + length:]
        return result


page_dictionary = json.loads((ROOT / 'i18n/page.en.json').read_text(encoding='utf-8'))
runtime_dictionary = json.loads((ROOT / 'i18n/runtime.en.json').read_text(encoding='utf-8'))
links = json.loads((ROOT / 'i18n/links.en.json').read_text(encoding='utf-8'))
chinese = (ROOT / 'lexorder.html').read_text(encoding='utf-8')
translator = Translator(chinese, page_dictionary)
english = translator.output()
unused = set(page_dictionary) - translator.used
if unused:
    raise ValueError(f'Unused page translation keys: {sorted(unused)}')
english = english.replace('<html dir="ltr" lang="zh-CN">', '<html dir="ltr" lang="en">', 1)
english = english.replace('href="./en.html" lang="en" aria-label="Read in English">EN</a>', 'href="./index.html" lang="zh-CN" aria-label="阅读中文版">中文</a>', 1)
for source, target in links.items():
    english = english.replace('href="' + source + '"', 'href="' + target + '"')

runtime_used = set()
runtime_counts = {}
for name in ('case-demo', 'workflow-demo', 'shell'):
    source = (ROOT / f'assets/site/{name}.js').read_text(encoding='utf-8')
    count = 0
    def replace_literal(match):
        global count
        raw = match.group()
        if not CJK.search(raw):
            return raw
        value = ast.literal_eval(raw)
        runtime_used.add(value)
        count += 1
        return json.dumps(runtime_dictionary[value], ensure_ascii=False)
    output = LITERAL.sub(replace_literal, source)
    (ROOT / f'assets/site/{name}.en.js').write_text(output, encoding='utf-8', newline='')
    english = english.replace(f'./assets/site/{name}.js?', f'./assets/site/{name}.en.js?')
    runtime_counts[name] = count
if set(runtime_dictionary) != runtime_used:
    raise ValueError('Runtime translation keys do not match the original scripts.')
(ROOT / 'index.html').write_text(chinese, encoding='utf-8', newline='')
(ROOT / 'en.html').write_text(english, encoding='utf-8', newline='')
print(json.dumps({'page_keys': len(translator.used), 'page_text_edits': len(translator.patches),
                  'runtime_keys': len(runtime_used), 'runtime_literal_edits': runtime_counts,
                  'original_motion_engine': 'unchanged'}, ensure_ascii=False))
