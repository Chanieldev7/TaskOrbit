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

// Story points are derived from stage (not user-entered)
const STAGE_POINTS = {
  Backlog: 2,
  "In Progress": 4,
  Review: 6,
  Done: 8,
};
const pointsForStage = (stage) => STAGE_POINTS[stage] ?? null;

// Helper
function cleanForm(data) {
  const cleaned = { ...data };
  if (cleaned.assignee_id === "") cleaned.assignee_id = null;
  if (cleaned.category_id === "") cleaned.category_id = null;
  if (cleaned.deadline === "") cleaned.deadline = null;
  // Remove story_points if present (server derives it)
  delete cleaned.story_points;
  return cleaned;
}

export default function KanbanPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);

  // Toast
  const [toast, setToast] = useState({ open: false, severity: "success", message: "" });
  const showToast = (severity, message) => setToast({ open: true, severity, message });
  const closeToast = (_, reason) => { if (reason !== "clickaway") setToast((t) => ({ ...t, open: false })); };

  // Create/Edit dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null); // null => create; object => edit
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

  // ---------- Create / Edit ----------
  const handleOpenCreate = () => {
    setEditing(null);
    setForm({
      title: "",
      description: "",
      assignee_id: "",
      category_id: "",
      deadline: "",
      stage: "Backlog",
    });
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

  // ---------- Delete ----------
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

  // Detectar en qué columna se soltó
  const detectStageFromPoint = (x, y) => {
    for (const stage of STAGES) {
      const elm = colRefs.current[stage];
      if (!elm) continue;
      const r = elm.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return stage;
    }
    return null;
  };

  // Función para hacer scroll automático al arrastrar cerca de los bordes
  const handleDrag = (e) => {
    const container = boardRef.current;
    if (!container) return;

    const { clientX, clientY } = e;
    const edgeSize = 100; // Distancia en px desde el borde para activar
    const step = 15;      // Velocidad del scroll

    // 1. Scroll Horizontal (Mueve el contenedor del tablero)
    const containerRect = container.getBoundingClientRect();

    // Si estamos cerca del borde izquierdo del contenedor/pantalla
    if (clientX < containerRect.left + edgeSize || clientX < edgeSize) {
      container.scrollLeft -= step;
    }
    // Si estamos cerca del borde derecho
    else if (clientX > containerRect.right - edgeSize || clientX > window.innerWidth - edgeSize) {
      container.scrollLeft += step;
    }

    // 2. Scroll Vertical (Mueve la ventana entera)
    if (clientY < edgeSize) {
      window.scrollBy(0, -step);
    } else if (clientY > window.innerHeight - edgeSize) {
      window.scrollBy(0, step);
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
        onDrag={handleDrag} // <--- Conectamos el auto-scroll aquí
        onStop={(e, data) => handleDragStop(task, e, data)}
        cancel=".no-drag"
      >
        <Card
          ref={draggableNodeRef}
          sx={{
            mb: { xs: 1, md: 1.5 },
            p: { xs: 1.25, md: 2 },
            borderRadius: 0,
            cursor: "grab",
            boxShadow: 0,
            opacity: 0.9,
            borderLeft: `4px solid ${category?.color || theme.palette.grey[400]}`,
            "&:hover": { opacity: 1, boxShadow: 2 },
            "&.dragging": { opacity: 1, transform: "scale(1.02)", zIndex: 9999 },
            bgcolor: theme.palette.background.paper,
            position: "relative" // Importante para Draggable
          }}
        >
          <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={1}>
            <Typography variant="subtitle2" fontWeight={800}>{task.title}</Typography>
            <IconButton
              size="small"
              className="no-drag"
              onClick={() => setExpandedId(expanded ? null : task.id)}
              sx={{ p: 0, transform: expanded ? "rotate(180deg)" : "none", transition: "transform .15s ease" }}
            >
              <ArrowDownIcon fontSize="small" color="action" />
            </IconButton>
          </Box>

          <Box display="flex" justifyContent="space-between" alignItems="center">
            <Stack direction="row" spacing={1}>
              {derivedPoints != null && (
                <Chip
                  label={`${derivedPoints} pts`}
                  size="small"
                  color="info"
                  sx={{ fontSize: 10, fontWeight: 700 }}
                />
              )}
            </Stack>

            {user ? (
              <Tooltip title={`${user.name} ${user.lastname}`}>
                <Avatar sx={{ width: 28, height: 28, bgcolor: theme.palette.secondary.main, fontSize: "0.75rem" }}>
                  {user.name[0]}
                </Avatar>
              </Tooltip>
            ) : (
              <Avatar sx={{ width: 28, height: 28, bgcolor: "grey.400", fontSize: "0.75rem" }}>?</Avatar>
            )}
          </Box>

          <Collapse in={expanded} timeout="auto" unmountOnExit>
            <Box mt={2} className="no-drag">
              {task.description && (
                <Typography variant="body2" sx={{ mb: 1.25 }}>{task.description}</Typography>
              )}

              <Grid container spacing={1.25}>
                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">Stage</Typography>
                  <Typography variant="body2" fontWeight={700}>{task.stage}</Typography>
                </Grid>

                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">Assignee</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {user ? `${user.name} ${user.lastname}` : "Unassigned"}
                  </Typography>
                </Grid>

                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">Story points</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {derivedPoints != null ? `${derivedPoints} pts` : "—"}
                  </Typography>
                </Grid>

                {category && (
                  <Grid item xs={12}>
                    <Chip
                      label={category.name}
                      size="small"
                      sx={{
                        bgcolor: `${category.color}1A`,
                        color: category.color,
                        fontWeight: 600,
                      }}
                    />
                  </Grid>
                )}
              </Grid>

              <Divider sx={{ my: 1.25 }} />
              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button
                  variant="outlined"
                  size="small"
                  onClick={(e) => { e.stopPropagation(); handleEdit(task); }}
                  startIcon={<EditIcon fontSize="small" />}
                  sx={{ borderWidth: "0.5px" }}
                >
                  Edit
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  size="small"
                  onClick={(e) => { e.stopPropagation(); askDelete(task); }}
                  startIcon={<DeleteIcon fontSize="small" />}
                  sx={{ borderWidth: "0.5px" }}
                >
                  Delete
                </Button>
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
    const pts = pointsForStage(stage);

    return (
      <Box
        ref={(el) => { colRefs.current[stage] = el; }}
        sx={{
          p: 1,
          height: "100%", // Ocupar todo el alto disponible del contenedor padre
          display: "flex",
          flexDirection: "column"
        }}
      >
        <Card
          sx={{
            p: 1.25,
            mb: 2,
            border: 0,
            borderRadius: 0,
            bgcolor: `${config.color}10`,
            flexShrink: 0
          }}
        >
          <Box display="flex" alignItems="center" justifyContent="space-between">
            <Box display="flex" alignItems="center" gap={1}>
              <Box sx={{ color: config.color }}>{config.icon}</Box>
              <Box display="flex" alignItems="baseline" gap={0.75}>
                <Typography variant="subtitle1" fontWeight={900} sx={{ color: config.color, lineHeight: 1 }}>
                  {config.label}
                </Typography>
                {pts != null && (
                  <Typography variant="caption" fontWeight={800} sx={{ color: config.color, opacity: 0.85, fontSize: "0.7rem" }}>
                    ({pts} pts)
                  </Typography>
                )}
              </Box>
            </Box>
            <Chip label={tasksInStage.length} size="small" sx={{ bgcolor: config.color, color: "white", fontWeight: 700 }} />
          </Box>
        </Card>

        <Box sx={{ flexGrow: 1, minHeight: "200px" }}>
          {tasksInStage.map((task) => <TaskCard key={task.id} task={task} />)}
          {tasksInStage.length === 0 && (
            <Card
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 0,
                textAlign: "center",
                color: "text.disabled",
                borderStyle: "dashed",
                bgcolor: "background.paper",
                opacity: 0.6,
              }}
            >
              No tasks here.
            </Card>
          )}
        </Box>
      </Box>
    );
  };

  return (
    <Box sx={{ p: 0, height: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} px={2} pt={2}>
        <Typography variant="h5" fontWeight={800}>Kanban Board</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={handleOpenCreate}
          size={isMobile ? "small" : "medium"}
        >
          {isMobile ? "Create" : "Create Task"}
        </Button>
      </Box>

      {/* LAYOUT TABLERO HORIZONTAL 
         - overflowX: auto permite el scroll lateral
         - flexDirection: row fuerza que las columnas estén lado a lado
      */}
      <Box
        ref={boardRef}
        sx={{
          display: "flex",
          flexDirection: "row", // SIEMPRE en fila
          gap: 2,
          px: 2,
          pb: 2,
          overflowX: "auto", // Scroll horizontal
          overflowY: "hidden", // El scroll vertical lo maneja cada columna si fuera necesario, o la ventana
          height: "100%",
          alignItems: "flex-start",
          // Scrollbars bonitos (opcional, para webkit)
          "&::-webkit-scrollbar": { height: 8 },
          "&::-webkit-scrollbar-thumb": { backgroundColor: "#ccc", borderRadius: 4 }
        }}
      >
        {STAGES.map((stage) => (
          <Box
            key={stage}
            sx={{
              minWidth: "300px", // Ancho fijo mínimo
              width: "320px",    // Ancho preferido
              flexShrink: 0,     // No encogerse
              height: "100%"
            }}
          >
            <KanbanColumn stage={stage} />
          </Box>
        ))}
      </Box>

      {/* --------- Create/Edit Dialog --------- */}
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        fullWidth
        maxWidth="md"
        PaperProps={{
          sx: (theme) => ({
            borderRadius: 2,
            overflow: "hidden",
            boxShadow: "0 12px 40px rgba(0,0,0,0.18)",
            border: `1px solid ${theme.palette.divider}`
          })
        }}
      >
        <Box sx={{
          px: 2.25, py: 1.5,
          background: (theme) => `linear-gradient(180deg, ${alpha(theme.palette.primary.main, .18)} 0%, ${alpha(theme.palette.background.paper, 0.4)} 100%)`,
          borderBottom: "1px solid",
          borderColor: "divider",
          display: "flex",
          alignItems: "center",
          gap: 1
        }}>
          <Typography variant="h6" fontWeight={800} letterSpacing="-0.01em" sx={{ flexGrow: 1 }}>
            {editing ? "Edit Task" : "Create Task"}
          </Typography>
          <IconButton aria-label="Close" onClick={() => setDialogOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </Box>

        <DialogContent sx={{ p: 2.5 }}>
          <Stack spacing={2}>
            <TextField
              label="Title"
              required
              fullWidth
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              InputProps={{ sx: { fontWeight: 800, letterSpacing: "-0.01em" } }}
            />

            <TextField
              label="Description"
              multiline
              minRows={3}
              fullWidth
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />

            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id="stage-label">Stage</InputLabel>
                  <Select
                    labelId="stage-label"
                    label="Stage"
                    value={form.stage}
                    onChange={(e) => setForm({ ...form, stage: e.target.value })}
                  >
                    {STAGES.map((s) => (
                      <MenuItem key={s} value={s}>{s}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.75, display: "block" }}>
                  Story points: <strong>{pointsForStage(form.stage)} pts</strong> (auto by stage)
                </Typography>
              </Grid>

              <Grid item xs={12} sm={6}>
                <TextField
                  type="date"
                  label="Deadline"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                />
              </Grid>

              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id="assignee-label">Assignee</InputLabel>
                  <Select
                    labelId="assignee-label"
                    label="Assignee"
                    value={form.assignee_id}
                    onChange={(e) => setForm({ ...form, assignee_id: e.target.value })}
                  >
                    <MenuItem value="">Unassigned</MenuItem>
                    {users.map((u) => (
                      <MenuItem key={u.id} value={u.id}>
                        {u.name} {u.lastname}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id="category-label">Category</InputLabel>
                  <Select
                    labelId="category-label"
                    label="Category"
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  >
                    <MenuItem value="">None</MenuItem>
                    {categories.map((c) => (
                      <MenuItem key={c.id} value={c.id}>
                        {c.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
            <Typography variant="caption" color="text.secondary">
              Tip: Press <strong>Ctrl/⌘+Enter</strong> to {editing ? "save changes" : "create"}.
            </Typography>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ p: 2, borderTop: "1px solid", borderColor: "divider", position: "sticky", bottom: 0, bgcolor: "background.paper" }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: 1, flexWrap: "wrap" }}>
            <Typography variant="body2" color="text.secondary">
              {editing ? `Editing #${editing?.id}` : "New task"}
            </Typography>
            <Box sx={{ display: "flex", gap: 1 }}>
              <Button onClick={() => setDialogOpen(false)} color="inherit">Cancel</Button>
              <Button variant="contained" onClick={handleSubmit} disabled={!form.title}>
                {editing ? "Save Changes" : "Create Task"}
              </Button>
            </Box>
          </Box>
        </DialogActions>
      </Dialog>

      {/* --------- Confirm Delete Dialog --------- */}
      <Dialog
        open={confirm.open}
        onClose={() => setConfirm({ open: false, item: null })}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { borderRadius: .8, p: 0.5 } }}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <WarningAmber color="warning" />
          Confirm deletion
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body1" sx={{ mb: 1 }}>
            Are you sure you want to delete this task?
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setConfirm({ open: false, item: null })} color="inherit">Cancel</Button>
          <Button variant="contained" color="error" startIcon={<DeleteIcon />} onClick={confirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>

      {/* --------- Snackbar / Toast --------- */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={closeToast}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert onClose={closeToast} severity={toast.severity} variant="filled" elevation={6} sx={{ minWidth: 260, borderRadius: 2 }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}