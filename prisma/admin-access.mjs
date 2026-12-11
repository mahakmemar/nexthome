// Run only by a server operator with direct access to the private database.
// Usage: DATABASE_URL=file:/app/data/app.db node prisma/admin-access.mjs grant user@example.com
import Database from "better-sqlite3";
const [action, email, ...extra] = process.argv.slice(2);
if (!["grant", "revoke"].includes(action) || !email?.includes("@") || extra.length || !process.env.DATABASE_URL?.startsWith("file:")) {
  console.error("Usage: DATABASE_URL=file:/path/app.db node prisma/admin-access.mjs <grant|revoke> <existing-account-email>");
  process.exit(1);
}
const db = new Database(process.env.DATABASE_URL.slice(5), { fileMustExist: true });
try {
  const result = db.transaction(() => {
    const users = db.prepare('SELECT id, name, email FROM "User" WHERE lower(email) = ?').all(email.trim().toLowerCase());
    if (users.length !== 1) throw new Error("Expected exactly one existing account with that email. No access was changed.");
    const user = users[0];
    db.prepare('UPDATE "User" SET "isAdmin" = ? WHERE id = ?').run(action === "grant" ? 1 : 0, user.id);
    return { ...user, isAdmin: action === "grant" };
  })();
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
