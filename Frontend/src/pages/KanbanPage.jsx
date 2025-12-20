import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Box, Typography, Button, Card, Grid, Chip, Avatar, IconButton, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, Stack,
  useTheme, useMediaQuery, Tooltip, Snackbar, Alert, FormControl, InputLabel, Select,
  Divider, Collapse
} from "@mui/material";
import {
  Add as AddIcon, Circle as CircleIcon, CheckCircle as CheckCircleIcon,
  Reviews as ReviewsIcon, Autorenew as ProcessIcon, KeyboardArrowDown as ArrowDownIcon,
  Close as CloseIcon, Edit as EditIcon, Delete as DeleteIcon, WarningAmber
} from "@mui/icons-material";
import { alpha } from "@mui/material/styles";
import Draggable from "react-draggable";
import { api } from "../api";

// -------------------------------
// Stage Configuration
// -------------------------------
const STAGE_CONFIG = {
  Backlog: { label: "Backlog", color: "#3f51b5", icon: <CircleIcon fontSize="small" /> },
  "In Progress": { label: "In Progress", color: "#f57c00", icon: <ProcessIcon fontSize="small" /> },
  Review: { label: "Review", color: "#9c27b0", icon: <ReviewsIcon fontSize="small" /> },
  Done: { label: "Done", color: "#2e7d32", icon: <CheckCircleIcon fontSize="small" /> },
};
const STAGES = Object.keys(STAGE_CONFIG);

const STAGE_POINTS = {
  Backlog: 2,
  "In Progress": 4,
  Review: 6,
  Done: 8,
};
const pointsForStage = (stage) => STAGE_POINTS[stage] ?? null;

function cleanForm(data) {
  const cleaned = { ...data };
  if (cleaned.assignee_id === "") cleaned.assignee_id = null;
  if (cleaned.category_id === "") cleaned.category_id = null;
  if (cleaned.deadline === "") cleaned.deadline = null;
  delete cleaned.story_points;
  return cleaned;
}

export default function KanbanPage() {
  const theme = useTheme();
  // Detect mobile (Breakpoints: xs, sm)
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);

  // Toast
  const [toast, setToast] = useState({ open: false, severity: "success", message: "" });
  const showToast = (severity, message) => setToast({ open: true, severity, message });
  const closeToast = (_, reason) => { if (reason !== "clickaway") setToast((t) => ({ ...t, open: false })); };

  // Create/Edit dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    assignee_id: "",
    category_id: "",
    deadline: "",
    stage: "Backlog",
  });

  // Confirm Delete
  const [confirm, setConfirm] = useState({ open: false, item: null });

  // UI
  const [expandedId, setExpandedId] = useState(null);
  const colRefs = useRef({});
  const boardRef = useRef(null);
  const [dragRerenderKey, setDragRerenderKey] = useState(0);

  useEffect(() => { load(); }, []);
  async function load() {
    try {
      const [tRes, uRes, cRes] = await Promise.all([
        api.get("/tasks"), api.get("/users"), api.get("/categories"),
      ]);
      setTasks(tRes.data.data);
      setUsers(uRes.data.data);
      setCategories(cRes.data.data);
    } catch (e) {
      console.error("Load failed", e);
    }
  }

  const tasksByStage = useMemo(() => {
    const map = {};
    STAGES.forEach((stage) => { map[stage] = tasks.filter((t) => t.stage === stage); });
    return map;
  }, [tasks]);

  const getUser = (id) => users.find((x) => x.id === id);
  const getCategory = (id) => categories.find((c) => c.id === id);

  // ---------- Handlers ----------
  const handleOpenCreate = () => {
    setEditing(null);
    setForm({ title: "", description: "", assignee_id: "", category_id: "", deadline: "", stage: "Backlog" });
    setDialogOpen(true);
  };

  const handleEdit = (task) => {
    setEditing(task);
    const formattedDeadline = task.deadline ? new Date(task.deadline).toISOString().split("T")[0] : "";
    setForm({
      title: task.title,
      description: task.description || "",
      assignee_id: task.assignee_id || "",
      category_id: task.category_id || "",
      deadline: formattedDeadline,
      stage: task.stage || "Backlog",
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    try {
      const payload = cleanForm(form);
      if (editing) {
        await api.put(`/tasks/${editing.id}`, payload);
        showToast("success", "Task updated.");
      } else {
        await api.post("/tasks", payload);
        showToast("success", "Task created.");
      }
      await load();
      setDialogOpen(false);
    } catch (e) {
      showToast("error", e?.response?.data?.message || e?.message || "Failed to save");
    }
  };

  const askDelete = (task) => setConfirm({ open: true, item: task });
  const confirmDelete = async () => {
    const t = confirm.item;
    setConfirm({ open: false, item: null });
    if (!t) return;
    try {
      await api.delete(`/tasks/${t.id}`);
      await load();
      if (expandedId === t.id) setExpandedId(null);
      showToast("success", "Task deleted.");
    } catch (e) {
      showToast("error", e?.response?.data?.message || e?.message || "Failed to delete");
    }
  };

  // ---------- Drag Logic & Auto Scroll ----------
  // Handles vertical scroll for mobile (Window) and horizontal for desktop (Container)

  const detectStageFromPoint = (x, y) => {
    for (const stage of STAGES) {
      const elm = colRefs.current[stage];
      if (!elm) continue;
      const r = elm.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return stage;
    }
    return null;
  };

  const handleDrag = (e) => {
    const { clientY, clientX } = e;
    const edgeSize = 80;
    const step = 25;

    // Mobile Logic: Scroll Window Vertically
    if (isMobile) {
      if (clientY < edgeSize) {
        window.scrollBy(0, -step);
      } else if (clientY > window.innerHeight - edgeSize) {
        window.scrollBy(0, step);
      }
    }

    // Desktop Logic: Scroll Container Horizontally
    if (!isMobile) {
      const container = boardRef.current;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        if (clientX < containerRect.left + edgeSize) {
          container.scrollLeft -= step;
        } else if (clientX > containerRect.right - edgeSize) {
          container.scrollLeft += step;
        }
      }
    }
  };

  const handleDragStop = async (task, e, data) => {
    const rect = data.node.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const targetStage = detectStageFromPoint(centerX, centerY);

    if (!targetStage || targetStage === task.stage) {
      setDragRerenderKey((k) => k + 1);
      return;
    }
    try {
      await api.patch(`/tasks/${task.id}/stage`, { stage: targetStage });
      await load();
      setDragRerenderKey((k) => k + 1);
      showToast("success", `Moved to ${STAGE_CONFIG[targetStage].label}`);
    } catch (err) {
      showToast("error", "Error updating task stage");
      setDragRerenderKey((k) => k + 1);
    }
  };

  const TaskCard = ({ task }) => {
    const user = getUser(task.assignee_id);
    const category = getCategory(task.category_id);
    const expanded = expandedId === task.id;
    const draggableNodeRef = useRef(null);
    const derivedPoints = pointsForStage(task.stage);

    return (
      <Draggable
        key={`${task.id}-${dragRerenderKey}`}
        nodeRef={draggableNodeRef}
        onDrag={handleDrag}
        onStop={(e, data) => handleDragStop(task, e, data)}
        cancel=".no-drag"
      >
        <Card
          ref={draggableNodeRef}
          sx={{
            mb: 1,
            p: 1.5,
            borderRadius: 0.7,
            cursor: "grab",
            position: "relative",
            zIndex: 1,
            "&:active": { cursor: "grabbing" },
            borderLeft: `4px solid ${category?.color || theme.palette.grey[400]}`,
            "&.react-draggable-dragging": {
              zIndex: 9999,
              boxShadow: theme.shadows[10],
              opacity: 0.9,
              transform: "scale(1.02)"
            },
            bgcolor: theme.palette.background.paper,
          }}
        >
          <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={0.5}>
            <Typography variant="subtitle2" fontWeight={700} sx={{ lineHeight: 1.2 }}>{task.title}</Typography>
            <IconButton
              size="small"
              className="no-drag"
              onClick={() => setExpandedId(expanded ? null : task.id)}
              sx={{ p: 0, ml: 1, transform: expanded ? "rotate(180deg)" : "none", transition: "transform .15s" }}
            >
              <ArrowDownIcon fontSize="small" color="action" />
            </IconButton>
          </Box>

          <Box display="flex" justifyContent="space-between" alignItems="center">
            <Stack direction="row" spacing={1}>
              {derivedPoints != null && (
                <Chip label={`${derivedPoints} pts`} size="small" color="info" sx={{ fontSize: 10, height: 20 }} />
              )}
            </Stack>
            {user ? (
              <Tooltip title={`${user.name} ${user.lastname}`}>
                <Avatar sx={{ width: 24, height: 24, bgcolor: theme.palette.secondary.main, fontSize: "0.7rem" }}>
                  {user.name[0]}
                </Avatar>
              </Tooltip>
            ) : (
              <Avatar sx={{ width: 24, height: 24, bgcolor: "grey.400", fontSize: "0.7rem" }}>?</Avatar>
            )}
          </Box>

          <Collapse in={expanded} timeout="auto" unmountOnExit>
            <Box mt={2} className="no-drag">
              {task.description && <Typography variant="body2" paragraph>{task.description}</Typography>}
              <Divider sx={{ my: 1 }} />
              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button size="small" onClick={(e) => { e.stopPropagation(); handleEdit(task); }}>Edit</Button>
                <Button size="small" color="error" onClick={(e) => { e.stopPropagation(); askDelete(task); }}>Delete</Button>
              </Box>
            </Box>
          </Collapse>
        </Card>
      </Draggable>
    );
  };

  const KanbanColumn = ({ stage }) => {
    const config = STAGE_CONFIG[stage];
    const tasksInStage = tasksByStage[stage] || [];

    return (
      <Box
        ref={(el) => { colRefs.current[stage] = el; }}
        sx={{
          // RESTORED DESKTOP LOGIC:
          // Desktop: 100% height (fills screen)
          // Mobile: "auto" height (compact stack)
          height: isMobile ? "auto" : "100%",
          display: "flex",
          flexDirection: "column",
          bgcolor: alpha(config.color, 0.05),
          borderRadius: 0.7,
          p: 1,
          minHeight: "140px"
        }}
      >
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={1.5} px={0.5}>
          <Box display="flex" alignItems="center" gap={1}>
            <Box sx={{ color: config.color }}>{config.icon}</Box>
            <Typography variant="subtitle2" fontWeight={800} sx={{ color: config.color }}>
              {config.label}
            </Typography>
          </Box>
          <Chip label={tasksInStage.length} size="small" sx={{ height: 20, fontSize: "0.7rem", bgcolor: config.color, color: "white" }} />
        </Box>

        <Box sx={{ flexGrow: 1 }}>
          {tasksInStage.map((task) => <TaskCard key={task.id} task={task} />)}
          {tasksInStage.length === 0 && (
            <Box
              sx={{
                border: `1px dashed ${theme.palette.divider}`,
                borderRadius: 0.7,
                p: 2,
                textAlign: "center",
                color: "text.disabled",
                fontSize: "0.8rem"
              }}
            >
              Drop here
            </Box>
          )}
        </Box>
      </Box>
    );
  };

  return (
    <Box sx={{
      p: 0,
      // RESTORED DESKTOP LOGIC:
      // Desktop: 100vh (fixed screen)
      // Mobile: "auto" (scrollable window)
      height: isMobile ? "auto" : "100vh",
      display: "flex",
      flexDirection: "column",
      // Prevent double scrolling
      overflowX: "hidden",
    }}>

      {/* Header Page */}
      <Box display="flex" justifyContent="space-between" alignItems="center" px={2} pt={2} pb={1}>
        <Typography variant="h5" fontWeight={800}>Kanban Board</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleOpenCreate}
          size="small"
        >
          New Task
        </Button>
      </Box>

      {/* MAIN BOARD CONTAINER */}
      <Box
        ref={boardRef}
        sx={{
          display: "flex",
          // Layout switch: Column (Mobile) vs Row (Desktop)
          flexDirection: { xs: "column", md: "row" },
          gap: { xs: 1, md: 2 },
          px: 2,
          pb: 4,

          // Scroll switch:
          // Mobile: No horizontal scroll (items fit 100%), window handles vertical
          // Desktop: Horizontal scroll enabled, vertical handled inside columns if needed
          overflowX: { xs: "hidden", md: "auto" },
          overflowY: { xs: "visible", md: "hidden" },

          // Height switch:
          // Mobile: auto (grows down)
          // Desktop: 100% (stays inside view)
          height: { xs: "auto", md: "100%" },
          alignItems: "flex-start",
        }}
      >
        {STAGES.map((stage) => (
          <Box
            key={stage}
            sx={{
              // RESTORED DESKTOP LOGIC:
              // Mobile: 100% width
              // Desktop: 320px fixed width
              width: { xs: "100%", md: "320px" },
              minWidth: { xs: "100%", md: "300px" },
              flexShrink: 0,

              // Mobile: Auto height (compact)
              // Desktop: 100% height (fill vertical space)
              height: { xs: "auto", md: "100%" }
            }}
          >
            <KanbanColumn stage={stage} />
          </Box>
        ))}
      </Box>

      {/* --- Dialogs & Snackbar (Same as before) --- */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>{editing ? "Edit Task" : "Create Task"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField label="Title" fullWidth value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
            <TextField label="Description" fullWidth multiline rows={3} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            <FormControl fullWidth>
              <InputLabel>Stage</InputLabel>
              <Select value={form.stage} label="Stage" onChange={e => setForm({ ...form, stage: e.target.value })}>
                {STAGES.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField type="date" label="Deadline" InputLabelProps={{ shrink: true }} fullWidth value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })} />
            <FormControl fullWidth>
              <InputLabel>Assignee</InputLabel>
              <Select value={form.assignee_id} label="Assignee" onChange={e => setForm({ ...form, assignee_id: e.target.value })}>
                <MenuItem value="">Unassigned</MenuItem>
                {users.map(u => <MenuItem key={u.id} value={u.id}>{u.name}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl fullWidth>
              <InputLabel>Category</InputLabel>
              <Select value={form.category_id} label="Category" onChange={e => setForm({ ...form, category_id: e.target.value })}>
                <MenuItem value="">None</MenuItem>
                {categories.map(c => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSubmit}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirm.open} onClose={() => setConfirm({ open: false, item: null })}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogActions>
          <Button onClick={() => setConfirm({ open: false, item: null })}>Cancel</Button>
          <Button color="error" onClick={confirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={3000} onClose={closeToast} anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert severity={toast.severity} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}