import express from "express";
import cors from "cors";
import pkg from "pg";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();
const { Pool } = pkg;

const pool = new Pool({
  user: process.env.DB_USER || "postgres",
  host: process.env.DB_HOST || "localhost",
  database: process.env.DB_NAME || "Proyecto_Final_DB",
  password: process.env.DB_PASSWORD || "postgres",
  port: Number(process.env.DB_PORT) || 5432,
  ssl: process.env.DB_SSL === "false" ? false : { rejectUnauthorized: false },
});

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

/* =========================
   Helper functions
   ========================= */
function sendError(res, status, code, message, opts = {}) {
  return res.status(status).json({
    ok: false,
    error: {
      code,
      message,
      field: opts.field,
      hint: opts.hint,
      details: opts.details,
    },
  });
}

const isNonEmpty = (v) => typeof v === "string" && v.trim().length > 0;
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v || "");
const isHexColor = (v) => /^#?[0-9A-Fa-f]{6}$/.test(v || "");
const isPositiveInt = (v) => Number.isInteger(v) && v > 0;
const isValidStage = (v) =>
  ["Backlog", "In Progress", "Review", "Done"].includes(v);

const parseId = (x) => {
  const n = Number(x);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Story points are derived from stage (not user-entered)
const storyPointsForStage = (stage) => {
  switch (stage) {
    case "Backlog":
      return 2;
    case "In Progress":
      return 4;
    case "Review":
      return 6;
    case "Done":
      return 8;
    default:
      return null;
  }
};

function mapPgError(err) {
  switch (err?.code) {
    case "23505":
      return { status: 409, code: "DUPLICATE", message: "Duplicate resource" };
    case "23503":
      return {
        status: 400,
        code: "INVALID_REFERENCE",
        message: "Invalid reference to another table",
      };
    case "22P02":
      return {
        status: 400,
        code: "BAD_FORMAT",
        message: "Invalid data format",
      };
    default:
      return {
        status: 500,
        code: "SERVER_ERROR",
        message: "Internal server error",
      };
  }
}

// Normalize a hex color to "#XXXXXX" uppercase
const normalizeHex = (v) => {
  let c = (v || "").trim();
  if (!c) return c;
  if (!c.startsWith("#")) c = "#" + c;
  return c.toUpperCase();
};

/* =========================
   Database Tables
   ========================= */
async function createUsersTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      lastname TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE
    );
  `);
}

async function createCategoriesTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL
    );
  `);
}

async function createTasksTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      assignee_id INTEGER REFERENCES users(id),
      category_id INTEGER REFERENCES categories(id),
      stage TEXT NOT NULL DEFAULT 'Backlog',
      deadline DATE,
      story_points INTEGER
    );
  `);
}

// Ensure unique constraints for categories (name and color)
async function ensureCategoryUniques() {
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_name ON categories (name);
  `);
  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_color ON categories (color);
  `);
}

/* =========================
   USERS CRUD
   ========================= */
// Get all users
app.get("/api/users", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, name, lastname, email FROM users ORDER BY id ASC"
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Create user
app.post("/api/users", async (req, res) => {
  try {
    const name = (req.body?.name ?? "").trim();
    const lastname = (req.body?.lastname ?? "").trim();
    const email = (req.body?.email ?? "").trim();

    if (!isNonEmpty(name))
      return sendError(res, 400, "REQUIRED", "Name is required", {
        field: "name",
        hint: "Provide a non-empty name",
      });
    if (!isNonEmpty(lastname))
      return sendError(res, 400, "REQUIRED", "Last name is required", {
        field: "lastname",
      });
    if (!isEmail(email))
      return sendError(res, 400, "BAD_EMAIL", "Email is invalid", {
        field: "email",
        hint: "Example: user@example.com",
      });

    const { rows } = await pool.query(
      `INSERT INTO users(name, lastname, email)
       VALUES($1, $2, $3)
       RETURNING id, name, lastname, email`,
      [name, lastname, email]
    );

    res.status(201).json({ ok: true, data: rows[0] });
  } catch (e) {
    if (e.code === "23505") {
      return sendError(
        res,
        409,
        "EMAIL_TAKEN",
        "A user with that email already exists",
        { field: "email" }
      );
    }
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Update user
app.put("/api/users/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id)
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });

    const name = (req.body?.name ?? "").trim();
    const lastname = (req.body?.lastname ?? "").trim();
    const email = (req.body?.email ?? "").trim();

    if (!isNonEmpty(name))
      return sendError(res, 400, "REQUIRED", "Name is required", { field: "name" });
    if (!isNonEmpty(lastname))
      return sendError(res, 400, "REQUIRED", "Last name is required", {
        field: "lastname",
      });
    if (!isEmail(email))
      return sendError(res, 400, "BAD_EMAIL", "Email is invalid", { field: "email" });

    const { rows } = await pool.query(
      `UPDATE users
       SET name=$1, lastname=$2, email=$3
       WHERE id=$4
       RETURNING id, name, lastname, email`,
      [name, lastname, email, id]
    );

    if (!rows[0]) return sendError(res, 404, "NOT_FOUND", "User not found");

    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    if (e.code === "23505") {
      return sendError(
        res,
        409,
        "EMAIL_TAKEN",
        "A user with that email already exists",
        { field: "email" }
      );
    }
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Delete user
app.delete("/api/users/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id)
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });

    const tasks = await pool.query(
      "SELECT COUNT(*)::int AS count FROM tasks WHERE assignee_id=$1",
      [id]
    );
    if (tasks.rows[0].count > 0) {
      return sendError(res, 400, "HAS_TASKS", "Cannot delete a user with assigned tasks", {
        hint: "Reassign or delete the user's tasks first",
      });
    }

    const { rowCount } = await pool.query("DELETE FROM users WHERE id=$1", [id]);
    if (rowCount === 0) return sendError(res, 404, "NOT_FOUND", "User not found");

    return res.status(204).end();
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

/* =========================
   CATEGORIES CRUD
   ========================= */
// Get all categories
app.get("/api/categories", async (_req, res) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, name, color FROM categories ORDER BY id ASC"
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Create category
app.post("/api/categories", async (req, res) => {
  try {
    const name = (req.body?.name ?? "").trim();
    let color = (req.body?.color ?? "").trim();

    if (!isNonEmpty(name))
      return sendError(res, 400, "REQUIRED", "Name is required", { field: "name" });
    if (!isHexColor(color))
      return sendError(res, 400, "BAD_COLOR", "Color must be a 6-digit hex value", {
        field: "color",
        hint: "Example: #1A2B3C",
      });

    color = normalizeHex(color);

    const { rows } = await pool.query(
      "INSERT INTO categories(name, color) VALUES($1, $2) RETURNING id, name, color",
      [name, color]
    );
    res.status(201).json({ ok: true, data: rows[0] });
  } catch (e) {
    if (e.code === "23505") {
      if (e.constraint === "uq_categories_name") {
        return sendError(res, 409, "CATEGORY_NAME_TAKEN", "Category name is already in use", {
          field: "name",
          hint: "Choose a different name",
        });
      }
      if (e.constraint === "uq_categories_color") {
        return sendError(
          res,
          409,
          "CATEGORY_COLOR_TAKEN",
          "Category color is already in use",
          { field: "color", hint: "Pick a different hex color" }
        );
      }
      return sendError(res, 409, "DUPLICATE", "Category already exists");
    }
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Update category
app.put("/api/categories/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id)
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });

    const name = (req.body?.name ?? "").trim();
    let color = (req.body?.color ?? "").trim();

    if (!isNonEmpty(name))
      return sendError(res, 400, "REQUIRED", "Name is required", { field: "name" });
    if (!isHexColor(color))
      return sendError(res, 400, "BAD_COLOR", "Color must be a 6-digit hex value", {
        field: "color",
      });

    color = normalizeHex(color);

    const { rows } = await pool.query(
      "UPDATE categories SET name=$1, color=$2 WHERE id=$3 RETURNING id, name, color",
      [name, color, id]
    );
    if (!rows[0]) return sendError(res, 404, "NOT_FOUND", "Category not found");

    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    if (e.code === "23505") {
      if (e.constraint === "uq_categories_name") {
        return sendError(res, 409, "CATEGORY_NAME_TAKEN", "Category name is already in use", {
          field: "name",
        });
      }
      if (e.constraint === "uq_categories_color") {
        return sendError(
          res,
          409,
          "CATEGORY_COLOR_TAKEN",
          "Category color is already in use",
          { field: "color" }
        );
      }
      return sendError(res, 409, "DUPLICATE", "Category already exists");
    }
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Delete category
app.delete("/api/categories/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id)
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });

    const tasks = await pool.query(
      "SELECT COUNT(*)::int AS count FROM tasks WHERE category_id=$1",
      [id]
    );
    if (tasks.rows[0].count > 0) {
      return sendError(res, 400, "HAS_TASKS", "Cannot delete category with assigned tasks", {
        hint: "Move or delete those tasks first",
      });
    }

    const { rowCount } = await pool.query("DELETE FROM categories WHERE id=$1", [id]);
    if (rowCount === 0) return sendError(res, 404, "NOT_FOUND", "Category not found");

    return res.status(204).end();
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

/* =========================
   TASKS CRUD
   ========================= */
// Get all tasks (with joins)
app.get("/api/tasks", async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        t.id,
        t.title,
        t.description,
        t.assignee_id,
        t.category_id,
        t.stage,
        t.deadline,
        t.story_points,
        u.name AS assignee_name,
        u.lastname AS assignee_lastname,
        c.name AS category_name,
        c.color AS category_color
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN categories c ON c.id = t.category_id
      ORDER BY t.id ASC
    `);
    res.json({ ok: true, data: rows });
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Create task
app.post("/api/tasks", async (req, res) => {
  try {
    const title = (req.body?.title ?? "").trim();
    const description = (req.body?.description ?? "").trim();
    const assignee_id =
      req.body?.assignee_id === null || req.body?.assignee_id === undefined
        ? null
        : Number(req.body.assignee_id);
    const category_id =
      req.body?.category_id === null || req.body?.category_id === undefined
        ? null
        : Number(req.body.category_id);
    const stage = (req.body?.stage ?? "Backlog").trim();
    const deadline = req.body?.deadline ?? null;

    const story_points = storyPointsForStage(stage);

    if (!isNonEmpty(title))
      return sendError(res, 400, "REQUIRED", "Title is required", { field: "title" });
    if (!isNonEmpty(description))
      return sendError(res, 400, "REQUIRED", "Description is required", {
        field: "description",
      });

    if (assignee_id !== null && !isPositiveInt(assignee_id))
      return sendError(res, 400, "BAD_TYPE", "assignee_id must be a positive integer or null", {
        field: "assignee_id",
      });
    if (category_id !== null && !isPositiveInt(category_id))
      return sendError(res, 400, "BAD_TYPE", "category_id must be a positive integer or null", {
        field: "category_id",
      });
    if (stage && !isValidStage(stage))
      return sendError(res, 400, "BAD_STAGE", "Stage is invalid", {
        field: "stage",
        hint: "Use one of: Backlog | In Progress | Review | Done",
      });

    const { rows } = await pool.query(
      `INSERT INTO tasks
        (title, description, assignee_id, category_id, stage, deadline, story_points)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, title, description, assignee_id, category_id,
                 stage, deadline, story_points`,
      [title, description, assignee_id, category_id, stage, deadline, story_points]
    );

    res.status(201).json({ ok: true, data: rows[0] });
  } catch (e) {
    if (e.code === "23503") {
      return sendError(
        res,
        400,
        "INVALID_REFERENCE",
        "assignee_id or category_id does not exist",
        { hint: "Verify assignee_id and category_id" }
      );
    }
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Update task (full update)
app.put("/api/tasks/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id)
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });

    const title = (req.body?.title ?? "").trim();
    const description = (req.body?.description ?? "").trim();
    const assignee_id =
      req.body?.assignee_id === null || req.body?.assignee_id === undefined
        ? null
        : Number(req.body.assignee_id);
    const category_id =
      req.body?.category_id === null || req.body?.category_id === undefined
        ? null
        : Number(req.body.category_id);
    const stage = (req.body?.stage ?? "").trim();
    const deadline = req.body?.deadline ?? null;

    const story_points = storyPointsForStage(stage);

    if (!isNonEmpty(title))
      return sendError(res, 400, "REQUIRED", "Title is required", { field: "title" });
    if (!isNonEmpty(description))
      return sendError(res, 400, "REQUIRED", "Description is required", {
        field: "description",
      });
    if (!isValidStage(stage))
      return sendError(res, 400, "BAD_STAGE", "Stage is invalid", {
        field: "stage",
        hint: "Use one of: Backlog | In Progress | Review | Done",
      });
    if (assignee_id !== null && !isPositiveInt(assignee_id))
      return sendError(res, 400, "BAD_TYPE", "assignee_id must be a positive integer or null", {
        field: "assignee_id",
      });
    if (category_id !== null && !isPositiveInt(category_id))
      return sendError(res, 400, "BAD_TYPE", "category_id must be a positive integer or null", {
        field: "category_id",
      });

    const { rows } = await pool.query(
      `UPDATE tasks
       SET title=$1,
           description=$2,
           assignee_id=$3,
           category_id=$4,
           stage=$5,
           deadline=$6,
           story_points=$7
       WHERE id=$8
       RETURNING id, title, description, assignee_id, category_id,
                 stage, deadline, story_points`,
      [title, description, assignee_id, category_id, stage, deadline, story_points, id]
    );

    if (!rows[0]) return sendError(res, 404, "NOT_FOUND", "Task not found");

    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    if (e.code === "23503") {
      return sendError(
        res,
        400,
        "INVALID_REFERENCE",
        "assignee_id or category_id does not exist",
        { hint: "Verify assignee_id and category_id" }
      );
    }
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Delete task
app.delete("/api/tasks/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (!id)
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });

    const { rowCount } = await pool.query("DELETE FROM tasks WHERE id=$1", [id]);
    if (rowCount === 0) return sendError(res, 404, "NOT_FOUND", "Task not found");

    return res.status(204).end();
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

// Update task stage (partial) + auto story_points
app.patch("/api/tasks/:id/stage", async (req, res) => {
  try {
    const id = parseId(req.params.id);
    const stage = (req.body?.stage ?? "").trim();

    if (!id)
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });
    if (!isNonEmpty(stage))
      return sendError(res, 400, "REQUIRED", "Stage is required", { field: "stage" });
    if (!isValidStage(stage))
      return sendError(res, 400, "BAD_STAGE", "Stage is invalid", {
        field: "stage",
        hint: "Use one of: Backlog | In Progress | Review | Done",
      });

    const { rows } = await pool.query(
      `UPDATE tasks
       SET stage=$1,
           story_points=$2
       WHERE id=$3
       RETURNING id, title, description, assignee_id, category_id,
                 stage, deadline, story_points`,
      [stage, storyPointsForStage(stage), id]
    );
    if (!rows[0]) return sendError(res, 404, "NOT_FOUND", "Task not found");

    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

/* =========================
   StoryPoints tied to USERS (Stats)
   ========================= */

/**
 * GET /api/stats/storypoints-by-user
 * Query:
 *   include_unassigned=0|1 (default 0)
 *   include_done=0|1 (default 1)
 *
 * Returns:
 *   [{ user_id, name, lastname, email, total_points, points_by_stage: {Backlog, In Progress, Review, Done} }]
 */
app.get("/api/stats/storypoints-by-user", async (req, res) => {
  try {
    const includeUnassigned = String(req.query.include_unassigned ?? "0") === "1";
    const includeDone = String(req.query.include_done ?? "1") === "1";

    const whereParts = [];
    if (!includeUnassigned) whereParts.push("t.assignee_id IS NOT NULL");
    if (!includeDone) whereParts.push("t.stage <> 'Done'");
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";

    // Compute points from stage to guarantee consistency
    const { rows } = await pool.query(
      `
      SELECT
        u.id AS user_id,
        u.name,
        u.lastname,
        u.email,

        COALESCE(SUM(
          CASE t.stage
            WHEN 'Backlog' THEN 2
            WHEN 'In Progress' THEN 4
            WHEN 'Review' THEN 6
            WHEN 'Done' THEN 8
            ELSE 0
          END
        ), 0)::int AS total_points,

        COALESCE(SUM(CASE WHEN t.stage = 'Backlog' THEN 2 ELSE 0 END), 0)::int AS backlog_points,
        COALESCE(SUM(CASE WHEN t.stage = 'In Progress' THEN 4 ELSE 0 END), 0)::int AS in_progress_points,
        COALESCE(SUM(CASE WHEN t.stage = 'Review' THEN 6 ELSE 0 END), 0)::int AS review_points,
        COALESCE(SUM(CASE WHEN t.stage = 'Done' THEN 8 ELSE 0 END), 0)::int AS done_points

      FROM users u
      LEFT JOIN tasks t ON t.assignee_id = u.id
      ${whereSql}
      GROUP BY u.id
      ORDER BY total_points DESC, u.id ASC
      `
    );

    const data = rows.map((r) => ({
      user_id: r.user_id,
      name: r.name,
      lastname: r.lastname,
      email: r.email,
      total_points: r.total_points,
      points_by_stage: {
        Backlog: r.backlog_points,
        "In Progress": r.in_progress_points,
        Review: r.review_points,
        Done: r.done_points,
      },
    }));

    return res.json({ ok: true, data });
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

/**
 * GET /api/users/:id/storypoints
 * Query:
 *   include_done=0|1 (default 1)
 *
 * Returns:
 *   { user_id, total_points, points_by_stage: {...} }
 */
app.get("/api/users/:id/storypoints", async (req, res) => {
  try {
    const userId = parseId(req.params.id);
    if (!userId) {
      return sendError(res, 400, "INVALID_ID", "ID must be a positive integer", {
        field: "id",
      });
    }

    const includeDone = String(req.query.include_done ?? "1") === "1";
    const whereSql = includeDone ? "" : "AND t.stage <> 'Done'";

    const u = await pool.query("SELECT id, name, lastname, email FROM users WHERE id=$1", [
      userId,
    ]);
    if (!u.rows[0]) return sendError(res, 404, "NOT_FOUND", "User not found");

    const { rows } = await pool.query(
      `
      SELECT
        COALESCE(SUM(
          CASE t.stage
            WHEN 'Backlog' THEN 2
            WHEN 'In Progress' THEN 4
            WHEN 'Review' THEN 6
            WHEN 'Done' THEN 8
            ELSE 0
          END
        ), 0)::int AS total_points,

        COALESCE(SUM(CASE WHEN t.stage = 'Backlog' THEN 2 ELSE 0 END), 0)::int AS backlog_points,
        COALESCE(SUM(CASE WHEN t.stage = 'In Progress' THEN 4 ELSE 0 END), 0)::int AS in_progress_points,
        COALESCE(SUM(CASE WHEN t.stage = 'Review' THEN 6 ELSE 0 END), 0)::int AS review_points,
        COALESCE(SUM(CASE WHEN t.stage = 'Done' THEN 8 ELSE 0 END), 0)::int AS done_points
      FROM tasks t
      WHERE t.assignee_id = $1
      ${whereSql}
      `,
      [userId]
    );

    const r = rows[0] || {};
    return res.json({
      ok: true,
      data: {
        user: u.rows[0],
        total_points: r.total_points ?? 0,
        points_by_stage: {
          Backlog: r.backlog_points ?? 0,
          "In Progress": r.in_progress_points ?? 0,
          Review: r.review_points ?? 0,
          Done: r.done_points ?? 0,
        },
      },
    });
  } catch (e) {
    const mapped = mapPgError(e);
    return sendError(res, mapped.status, mapped.code, mapped.message);
  }
});

/* =========================
   AI Executive Summary
   ========================= */

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const todayISO = (tz = process.env.APP_TZ || "America/Puerto_Rico") =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

// GET /api/ai/daily-summary?assignee_id=3&tz=America/Puerto_Rico
app.get("/api/ai/daily-summary", async (req, res) => {
  try {
    const tz =
      typeof req.query.tz === "string" && req.query.tz.trim()
        ? req.query.tz.trim()
        : undefined;
    const today = todayISO(tz);
    const assigneeId = req.query.assignee_id ? Number(req.query.assignee_id) : null;

    if (assigneeId !== null && (!Number.isInteger(assigneeId) || assigneeId <= 0))
      return sendError(res, 400, "BAD_TYPE", "assignee_id must be a positive integer", {
        field: "assignee_id",
      });

    const params = [today];
    let where = "t.stage <> 'Done' AND t.deadline::date = $1";
    if (assigneeId !== null) {
      params.push(assigneeId);
      where += ` AND t.assignee_id = $${params.length}`;
    }

    const { rows } = await pool.query(
      `
      SELECT 
        t.id, t.title, t.stage, t.deadline, t.story_points,
        COALESCE(TRIM(u.name || ' ' || u.lastname), NULL) AS assignee,
        c.name AS category
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      LEFT JOIN categories c ON c.id = t.category_id
      WHERE ${where}
      ORDER BY t.id ASC
    `,
      params
    );

    const tasksToday = rows.map((r) => ({
      id: r.id,
      title: r.title,
      assignee: r.assignee,
      category: r.category,
      deadline: r.deadline ? r.deadline.toISOString().slice(0, 10) : null,
      story_points: r.story_points,
    }));

    const systemPrompt = `
Return ONLY valid JSON (no text before or after). Use this exact shape:
{
  "date": "YYYY-MM-DD",
  "count": <number>,
  "tasks": [
    { "id": <number>, "title": <string>, "assignee": <string|null>, "category": <string|null>, "deadline": <string|null>, "story_points": <number|null> }
  ],
  "suggestions": [<string>, ...] // 3-5 short actionable bullets
}
Do not add extra fields or text.`;

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: JSON.stringify({
            date: today,
            count: tasksToday.length,
            tasks: tasksToday,
          }),
        },
      ],
    });

    const text = completion.choices[0]?.message?.content || "{}";
    const data = JSON.parse(text);

    data.date = data.date || today;
    data.count = typeof data.count === "number" ? data.count : tasksToday.length;
    if (!Array.isArray(data.tasks)) data.tasks = tasksToday;

    return res.json({ ok: true, data });
  } catch (err) {
    console.error("AI Summary Error:", err);
    return sendError(res, 500, "SERVER_ERROR", err?.message || "Internal error");
  }
});

/* =========================
   404 for unknown routes
   ========================= */
app.use((req, res) => {
  return sendError(res, 404, "ROUTE_NOT_FOUND", "Route not found", {
    details: { method: req.method, path: req.originalUrl },
  });
});

/* =========================
   Server start
   ========================= */
app.listen(port, "0.0.0.0", async () => {
  console.log(`Server running on port ${port}`);
  try {
    const client = await pool.connect();
    try {
      await client.query("SELECT 1");
      console.log("Connected to the database!");
      await createUsersTable();
      await createCategoriesTable();
      await createTasksTable();
      await ensureCategoryUniques();

      // Keep story_points consistent with stage (Backlog=2, In Progress=4, Review=6, Done=8)
      await pool.query(`
        UPDATE tasks
        SET story_points = CASE stage
          WHEN 'Backlog' THEN 2
          WHEN 'In Progress' THEN 4
          WHEN 'Review' THEN 6
          WHEN 'Done' THEN 8
          ELSE story_points
        END;
      `);

      console.log("Tables ready.");
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("Database init error:", err);
  }
});