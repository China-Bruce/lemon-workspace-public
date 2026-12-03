// SQLite 驱动适配层：
//   - Node 22.13+ / 23.4+ 自带 node:sqlite —— 纯内置，无需原生编译（Windows 本地版用它）
//   - 其他 Node 版本回退到 better-sqlite3（optionalDependency，需要预编译包或编译环境）
// 通过环境变量 SQLITE_DRIVER=auto|node|better 强制选择，默认 auto（优先 node:sqlite）。
// 对外提供与 better-sqlite3 相同的最小子集：prepare().run/get/all、exec、pragma、transaction。

function loadNodeSqlite() {
  // 屏蔽 node:sqlite 的 ExperimentalWarning，避免吓到用户
  const orig = process.emitWarning;
  process.emitWarning = function (w, ...rest) {
    const msg = typeof w === 'string' ? w : w && w.message;
    const type = typeof rest[0] === 'string' ? rest[0] : rest[0] && rest[0].type;
    if ((type === 'ExperimentalWarning' || (w && w.name === 'ExperimentalWarning')) && /sqlite/i.test(String(msg))) return;
    return orig.call(process, w, ...rest);
  };
  try { return require('node:sqlite'); } catch { return null; } finally { setImmediate(() => { process.emitWarning = orig; }); }
}

function wrapNode(DatabaseSync, file) {
  const raw = new DatabaseSync(file);
  let depth = 0, sp = 0;
  const db = {
    driver: 'node:sqlite',
    prepare: sql => raw.prepare(sql),
    exec: sql => raw.exec(sql),
    pragma: s => { const st = raw.prepare('PRAGMA ' + s); try { return st.all(); } catch { raw.exec('PRAGMA ' + s); return []; } },
    close: () => raw.close(),
    // 与 better-sqlite3 一致：transaction(fn) 返回一个函数，调用时在事务中执行，抛错即回滚；支持嵌套（SAVEPOINT）
    transaction(fn) {
      return function (...args) {
        if (depth === 0) {
          raw.exec('BEGIN IMMEDIATE');
          depth++;
          try { const r = fn.apply(this, args); raw.exec('COMMIT'); return r; }
          catch (e) { try { raw.exec('ROLLBACK'); } catch {} throw e; }
          finally { depth--; }
        }
        const name = `sp_${++sp}`;
        raw.exec(`SAVEPOINT ${name}`);
        depth++;
        try { const r = fn.apply(this, args); raw.exec(`RELEASE ${name}`); return r; }
        catch (e) { raw.exec(`ROLLBACK TO ${name}`); raw.exec(`RELEASE ${name}`); throw e; }
        finally { depth--; }
      };
    },
  };
  return db;
}

function open(file) {
  const want = (process.env.SQLITE_DRIVER || 'auto').toLowerCase();
  if (want !== 'better') {
    const mod = loadNodeSqlite();
    if (mod && mod.DatabaseSync) return wrapNode(mod.DatabaseSync, file);
    if (want === 'node') throw new Error(`当前 Node ${process.version} 没有可用的 node:sqlite，请使用 Node 22.13+，或设置 SQLITE_DRIVER=better`);
  }
  let Better;
  try { Better = require('better-sqlite3'); } catch (e) {
    throw new Error(`没有可用的 SQLite 驱动：Node ${process.version} 不带 node:sqlite，且未安装 better-sqlite3。\n请升级到 Node 22.13+（推荐），或执行 npm install better-sqlite3。\n原始错误：${e.message}`);
  }
  const db = new Better(file);
  db.driver = 'better-sqlite3';
  return db;
}

module.exports = { open };
