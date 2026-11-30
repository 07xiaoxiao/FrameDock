import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { rolePermissions, type Role, type RoleCode, type RolePermissions } from './src/lib/role-permissions';

type RoleFields = { name?: string; description?: string; enabled?: boolean; permissions?: RolePermissions };
const roleQuery = `
  SELECT roles.code, roles.name, roles.description, roles.enabled, policies.rules
  FROM admin_roles roles LEFT JOIN admin_role_permissions policies USING (code)
`;

function roleFromRow(row: Record<string, unknown>): Role {
  const code = row.code as RoleCode;
  return {
    code, name: String(row.name), description: String(row.description), enabled: row.enabled === 1,
    permissions: rolePermissions(code, typeof row.rules === 'string' ? JSON.parse(row.rules) : null),
  };
}

export function localAdminSessions(databasePath: string) {
  let db: DatabaseSync | undefined;

  function database() {
    if (db) return db;
    mkdirSync(dirname(databasePath), { recursive: true });
    const opened = new DatabaseSync(databasePath);
    try {
      opened.exec(`
        PRAGMA busy_timeout = 5000;
        CREATE TABLE IF NOT EXISTS admin_sessions (
          token_hash BLOB PRIMARY KEY,
          expires_at INTEGER NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS admin_owner (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          email TEXT,
          setup_hash BLOB,
          setup_expires_at INTEGER
        ) STRICT;
        INSERT OR IGNORE INTO admin_owner (id) VALUES (1);
        CREATE TABLE IF NOT EXISTS admin_owner_oauth (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          email TEXT NOT NULL,
          identity TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS admin_owner_oauth_aliases (
          identity TEXT PRIMARY KEY,
          email TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS admin_menu_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          version INTEGER NOT NULL,
          settings TEXT NOT NULL
        ) STRICT;
        INSERT OR IGNORE INTO admin_menu_settings VALUES (1, 0, '{}');
        CREATE TABLE IF NOT EXISTS admin_roles (
          code TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL,
          enabled INTEGER NOT NULL CHECK (enabled IN (0, 1))
        ) STRICT;
        INSERT OR IGNORE INTO admin_roles VALUES
          ('admin', '管理员', '管理 FrameDock 后台和 Muse 账号', 1),
          ('user', '用户', '普通业务用户', 1);
        CREATE TABLE IF NOT EXISTS admin_role_permissions (
          code TEXT PRIMARY KEY,
          rules TEXT NOT NULL
        ) STRICT;
      `);
      db = opened;
      return db;
    } catch (error) {
      opened.close();
      throw error;
    }
  }

  return {
    ownerEmail() {
      return database().prepare('SELECT email FROM admin_owner WHERE id=1').get()?.email as string | null;
    },
    setupAvailable(now: number) {
      return Boolean(database().prepare(`
        SELECT 1 FROM admin_owner WHERE id=1 AND email IS NULL AND setup_hash IS NOT NULL AND setup_expires_at>?
      `).get(now));
    },
    issueSetup(tokenHash: Buffer, expiresAt: number) {
      return database().prepare(`
        UPDATE admin_owner SET setup_hash=?,setup_expires_at=? WHERE id=1 AND email IS NULL
      `).run(tokenHash, expiresAt).changes === 1;
    },
    validSetup(tokenHash: Buffer, now: number) {
      return Boolean(database().prepare(`
        SELECT 1 FROM admin_owner WHERE id=1 AND email IS NULL AND setup_hash=? AND setup_expires_at>?
      `).get(tokenHash, now));
    },
    finishSetup(tokenHash: Buffer, email: string, now: number, identity?: string) {
      const db = database();
      db.exec('BEGIN IMMEDIATE');
      try {
        const claimed = db.prepare(`
        UPDATE admin_owner SET email=?,setup_hash=NULL,setup_expires_at=NULL
        WHERE id=1 AND email IS NULL AND setup_hash=? AND setup_expires_at>?
        `).run(email, tokenHash, now).changes === 1;
        if (claimed && identity) db.prepare('INSERT INTO admin_owner_oauth VALUES (1,?,?)').run(email, identity);
        db.exec('COMMIT');
        return claimed;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    ownerOAuth() {
      return database().prepare('SELECT email, identity FROM admin_owner_oauth WHERE id=1').get() as
        { email: string; identity: string } | undefined;
    },
    ownerOAuthAlias(identity: string) {
      return database().prepare('SELECT email FROM admin_owner_oauth_aliases WHERE identity=?').get(identity)?.email as string | undefined;
    },
    linkOwnerOAuth(email: string, identity: string) {
      const db = database();
      db.exec('BEGIN IMMEDIATE');
      try {
        const current = db.prepare('SELECT email,identity FROM admin_owner_oauth WHERE id=1').get();
        if (current?.email === email) {
          if (current.identity !== identity) {
            db.prepare(`INSERT INTO admin_owner_oauth_aliases VALUES (?,?)
              ON CONFLICT(identity) DO UPDATE SET email=excluded.email`).run(identity, email);
          }
        } else {
          db.prepare('DELETE FROM admin_owner_oauth_aliases').run();
          db.prepare(`INSERT INTO admin_owner_oauth VALUES (1,?,?)
            ON CONFLICT(id) DO UPDATE SET email=excluded.email, identity=excluded.identity`).run(email, identity);
        }
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    has(tokenHash: Buffer, now: number) {
      return Boolean(database().prepare(
        'SELECT 1 FROM admin_sessions WHERE token_hash = ? AND expires_at > ?',
      ).get(tokenHash, now));
    },
    replace(previousHash: Buffer | undefined, nextHash: Buffer, now: number, expiresAt: number) {
      const connection = database();
      connection.exec('BEGIN IMMEDIATE');
      try {
        connection.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(now);
        if (previousHash) connection.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(previousHash);
        connection.prepare('INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)').run(nextHash, expiresAt);
        connection.exec('COMMIT');
      } catch (error) {
        connection.exec('ROLLBACK');
        throw error;
      }
    },
    remove(tokenHash: Buffer) {
      database().prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
    },
    readMenuSettings() {
      const row = database().prepare('SELECT version, settings FROM admin_menu_settings WHERE id = 1').get() as
        { version: number; settings: string };
      return { version: row.version, settings: JSON.parse(row.settings) };
    },
    saveMenuSettings(version: number, settings: string) {
      return database().prepare(
        'UPDATE admin_menu_settings SET version = version + 1, settings = ? WHERE id = 1 AND version = ?',
      ).run(settings, version).changes === 1;
    },
    listRoles() {
      return database().prepare(roleQuery + ' ORDER BY roles.code').all().map(roleFromRow);
    },
    readRole(code: RoleCode) {
      const row = database().prepare(roleQuery + ' WHERE roles.code = ?').get(code);
      return row && roleFromRow(row);
    },
    updateRole(code: RoleCode, changes: RoleFields) {
      const connection = database();
      connection.exec('BEGIN IMMEDIATE');
      try {
        const written = connection.prepare(`
          UPDATE admin_roles SET name = coalesce(?, name), description = coalesce(?, description),
            enabled = coalesce(?, enabled) WHERE code = ?
        `).run(changes.name ?? null, changes.description ?? null,
          changes.enabled === undefined ? null : Number(changes.enabled), code);
        if (written.changes === 1 && changes.permissions !== undefined) {
          connection.prepare(`
            INSERT INTO admin_role_permissions (code, rules) VALUES (?, ?)
            ON CONFLICT(code) DO UPDATE SET rules = excluded.rules
          `).run(code, JSON.stringify(rolePermissions(code, changes.permissions)));
        }
        const row = connection.prepare(roleQuery + ' WHERE roles.code = ?').get(code);
        const result = row && roleFromRow(row);
        connection.exec('COMMIT');
        return result;
      } catch (error) {
        connection.exec('ROLLBACK');
        throw error;
      }
    },
    close() {
      db?.close();
      db = undefined;
    },
  };
}
