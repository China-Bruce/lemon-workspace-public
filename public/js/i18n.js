/* Lemon Workspace i18n：极简中英双语。
 * 源文案保持中文；这里是「中文 → English」词典，{} 为占位符（英文里用 {0} {1}… 指定顺序）。
 * 浏览器端：lang=en 时用 MutationObserver 自动翻译页面文字与 placeholder/title 等属性，
 *           并包装 alert/confirm/prompt；<html lang>、document.title 同步。
 * Node 端：server.js require 本文件，按 lang cookie / Accept-Language 翻译接口错误信息。 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.I18N = m; m.boot(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // 词典在 i18n-en.js：Node 端直接 require；浏览器端只有 lang=en 时才在 <head> 里同步加载（中文界面不下载这 50 KB）
  const RAW_SRC = () => (typeof module === 'object' && module.exports && typeof require === 'function' ? require('./i18n-en.js') : (typeof self !== 'undefined' && self.I18N_RAW) || '');
  const CJK = /[\u3400-\u9fff]/;
  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  const exact = new Map();
  const patterns = [];
  let parsed = false;
  function parse() {
  if (parsed) return; const RAW = RAW_SRC(); if (!RAW) return; parsed = true;
  RAW.split('\n').forEach(line => {
    const i = line.indexOf('|');
    if (i <= 0) return;
    const zh = norm(line.slice(0, i).replace(/\\n/g, '\n'));
    const en = line.slice(i + 1).replace(/\\n/g, '\n');
    if (zh.includes('{}')) {
      const parts = zh.split('{}');
      const re = new RegExp('^' + parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).map((p, i, a) => i < a.length - 1 && /^[年月日]/.test(a[i + 1]) ? p + '\u0000' : p).join('(.+?)').replace(/\u0000\(\.\+\?\)/g, '(\\d+)') + '$', 's'); // 「{}月{}日」里的占位只配数字（「周日」的「日」不算）
      patterns.push({ re, en, lit: parts.join('').length, n: parts.length - 1 });
    } else exact.set(zh, en);
  });
  patterns.sort((a, b) => b.lit - a.lit);
  }

  const cache = new Map();
  function core(s, depth) {
    if (!CJK.test(s)) return s;
    const n = norm(s);
    if (exact.has(n)) return exact.get(n);
    if (depth > 4) return null;
    for (const p of patterns) {
      const m = p.re.exec(n);
      if (!m) continue;
      const g = m.slice(1).map(x => { const t = tr(x, depth + 1); return t; });
      return p.en.replace(/\{(\d)\}/g, (_, k) => (g[+k] != null ? g[+k] : ''));
    }
    if (s.includes('\n')) { const r = s.split('\n').map(x => tr(x, depth + 1)); return r.join('\n'); }
    for (const sep of [' · ', ' | ', '｜', '；', '：', '，', '、']) {
      if (!s.includes(sep)) continue;
      const parts = s.split(sep);
      const out = parts.map(x => tr(x, depth + 1));
      if (out.some((x, i) => x !== parts[i])) {
        const join = { '；': '; ', '：': ': ', '，': ', ', '、': ', ' }[sep] || sep;
        return out.join(join);
      }
    }
    // 去掉首尾的非中文字符（emoji、符号、数字）再试
    const m = /^([^\u3400-\u9fff]*)(.*[\u3400-\u9fff])([^\u3400-\u9fff]*)$/s.exec(s);
    if (m && (m[1] || m[3])) { const c = core(m[2], depth + 1); if (c != null) return m[1] + c + m[3]; }
    // 中文标点结尾
    const m2 = /^(.*?)([。！？～…]+)$/s.exec(s);
    if (m2) { const c = core(m2[1], depth + 1); if (c != null) return c + m2[2].replace(/。/g, '.').replace(/！/g, '!').replace(/？/g, '?').replace(/～/g, '~'); }
    return null;
  }
  function tr(s, depth) {
    if (s == null) return s;
    s = String(s);
    if (!CJK.test(s)) return s;
    if (!parsed) { parse(); if (!parsed) return s; }
    const key = s;
    if (!depth && cache.has(key)) return cache.get(key);
    const lead = /^\s*/.exec(s)[0], trail = /\s*$/.exec(s)[0];
    const body = s.includes('\n') ? s.trim() : norm(s);
    const r = core(body, depth || 0);
    const out = r == null ? s : lead + r + trail;
    if (!depth) { if (cache.size > 5000) cache.clear(); cache.set(key, out); }
    return out;
  }
  // 用法：I18N.t('你好，{}！', name) —— 先按中文模板填值，再整句翻译
  const fill = (s, vars) => { let i = 0; return vars == null ? String(s) : String(s).replace(/\{\}/g, () => { const v = vars[i++]; return v != null ? v : ''; }); };

  // ---------- 服务端 ----------
  function langFromHeaders(cookieLang, acceptLang) {
    if (cookieLang === 'en' || cookieLang === 'zh') return cookieLang;
    const first = String(acceptLang || '').split(',')[0].trim().toLowerCase();
    if (!first || first === '*' || first.startsWith('zh')) return 'zh';
    return 'en';
  }
  function translateFor(lang, s) { return lang === 'en' ? tr(s) : s; }

  // ---------- 浏览器端 ----------
  const LS = 'lemon.lang';
  let lang = 'zh';
  function readCookie() { const m = /(?:^|;\s*)lang=(zh|en)/.exec(typeof document !== 'undefined' ? document.cookie : ''); return m ? m[1] : null; }
  function browserLang() {
    const l = (typeof navigator !== 'undefined' && ((navigator.languages && navigator.languages[0]) || navigator.language)) || 'zh';
    return /^zh/i.test(l) ? 'zh' : 'en';
  }
  function pref() { try { const s = localStorage.getItem(LS); return s === 'zh' || s === 'en' ? s : ''; } catch (e) { return ''; } }
  function writeCookie(l) { try { document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`; } catch (e) { /* ignore */ } }
  // p: 'zh' | 'en' | ''（跟随浏览器）；返回是否需要刷新
  function setPref(p) {
    try { if (p === 'zh' || p === 'en') localStorage.setItem(LS, p); else localStorage.removeItem(LS); } catch (e) { /* ignore */ }
    const next = p || browserLang();
    writeCookie(next);
    return next !== lang;
  }
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip'];
  const skip = el => el && el.closest && el.closest('[translate="no"],script,style,textarea,[contenteditable="true"]');
  function trNode(n) {
    if (n.nodeType === 3) {
      if (!CJK.test(n.nodeValue) || skip(n.parentElement)) return;
      const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v;
    } else if (n.nodeType === 1) {
      if (skip(n)) return;
      trAttrs(n);
      const w = document.createTreeWalker(n, 5 /* ELEMENT | TEXT */);
      let c; while ((c = w.nextNode())) {
        if (c.nodeType === 1) { if (!skip(c)) trAttrs(c); }
        else if (CJK.test(c.nodeValue) && !skip(c.parentElement)) { const v = tr(c.nodeValue); if (v !== c.nodeValue) c.nodeValue = v; }
      }
    }
  }
  function trAttrs(el) {
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v && CJK.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
    if ((el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit')) && CJK.test(el.value)) { const t = tr(el.value); if (t !== el.value) el.value = t; }
  }
  function boot() {
    if (typeof document === 'undefined') return;
    // ?lang=en / ?lang=zh（搜索引擎的 hreflang 链接）优先，其次是个人设置，最后跟随浏览器
    const ql = /[?&]lang=(zh|en)(?:&|$)/.exec(location.search || '');
    lang = (ql && ql[1]) || pref() || browserLang();
    if (readCookie() !== lang) writeCookie(lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    if (lang !== 'en') return;
    // 英文词典按需加载：本文件是 <head> 里的同步脚本，document.write 插入的脚本会在页面继续解析之前执行完
    if (!self.I18N_RAW && document.readyState === 'loading') {
      const src = (self.__ASSETS && self.__ASSETS['/js/i18n-en.js']) || '/js/i18n-en.js';
      document.write('<script src="' + src + '"><\/script>');
    }
    const na = window.alert.bind(window), nc = window.confirm.bind(window), np = window.prompt.bind(window);
    window.alert = m => na(tr(m));
    window.confirm = m => nc(tr(m));
    window.prompt = (m, d) => np(tr(m), d != null ? tr(d) : d);
    const start = () => {
      { const d = document.title, t = d && CJK.test(d) ? tr(d) : d; if (t !== d) document.title = t; }
      trNode(document.body);
      new MutationObserver(list => {
        for (const r of list) {
          if (r.type === 'characterData') trNode(r.target);
          else if (r.type === 'attributes') { if (!skip(r.target)) trAttrs(r.target); }
          else r.addedNodes.forEach(trNode);
        }
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat('value') });
      const tt = document.querySelector('title');
      if (tt) new MutationObserver(() => { const d = document.title; if (CJK.test(d)) { const t = tr(d); if (t !== d) document.title = t; } }).observe(tt, { childList: true, characterData: true, subtree: true });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
  return {
    get lang() { return lang; },
    t: (s, ...vars) => { const z = fill(s, vars.length ? vars : null); return lang === 'en' ? tr(z) : z; },
    tr, pref, setPref, browserLang, boot, langFromHeaders, translateFor,
    _size: () => (parse(), { exact: exact.size, patterns: patterns.length }),
  };
});
