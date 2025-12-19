import React, { useEffect, useRef, useState } from "react";
import {
  Box, Typography, Button, Card, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, Chip,
  Avatar, Grid, Divider, Stack, Collapse, Tooltip,
  Select, FormControl, InputLabel, Snackbar, Alert, Slide,
  IconButton, useMediaQuery
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { Add, Edit, Delete, WarningAmber, Close as CloseIcon } from "@mui/icons-material";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import NumbersIcon from "@mui/icons-material/FormatListNumbered";
import { api } from "../api";

// ---------- Constants ----------
const STAGE_OPTIONS = ["Backlog", "In Progress", "Review", "Done"];

// Story points derived by stage
const POINTS_BY_STAGE = {
  Backlog: 2,
  "In Progress": 4,
  Review: 6,
  Done: 8,
};
const pointsForStage = (stage) => POINTS_BY_STAGE[stage] ?? null;
const getPoints = (task) => {
  // prefer derived points; fallback to DB value if ever needed
  const derived = pointsForStage(task?.stage);
  return derived ?? task?.story_points ?? null;
};

// ---------- Helpers ----------
const stageBorderColor = (stage, theme) => {
  switch (stage) {
    case "Done": return theme.palette.success.main;
    case "In Progress": return theme.palette.warning.main;
    case "Review": return theme.palette.secondary.main;
    default: return theme.palette.text.disabled; // Backlog
  }
};

function cleanForm(data) {
  const cleaned = { ...data };
  if (cleaned.assignee_id === "") cleaned.assignee_id = null;
  if (cleaned.category_id === "") cleaned.category_id = null;
  if (cleaned.deadline === "") cleaned.deadline = null;
  return cleaned;
}

const initialsOf = (name = "", lastname = "") =>
  `${(name?.[0] || "").toUpperCase()}${(lastname?.[0] || "").toUpperCase()}`;

// Sort helpers (Asc A→Z / num→Asc)
const compareAsc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Safely extract API error message
const apiErrorMsg = (e, fallback = "Unexpected error") =>
  e?.response?.data?.message || e?.response?.data?.error || e?.message || fallback;

// Transition for confirm dialog
const Transition = React.forwardRef(function Transition(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

export default function TasksPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    title: "", description: "", assignee_id: "", category_id: "",
    deadline: "", stage: "Backlog"
  });

  const [expandedId, setExpandedId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);

  // sort: default by ID
  const [orderKey, setOrderKey] = useState("id");

  const [toast, setToast] = useState({ open: false, severity: "success", message: "" });
  const showToast = (severity, message) => setToast({ open: true, severity, message });
  const closeToast = (_, reason) => { if (reason === "clickaway") return; setToast((t) => ({ ...t, open: false })); };

  const [confirm, setConfirm] = useState({ open: false, items: [] });
  const openConfirm = (items) => setConfirm({ open: true, items: Array.isArray(items) ? items : [items] });
  const closeConfirm = () => setConfirm({ open: false, items: [] });

  useEffect(() => { (async () => { try { await load(); } catch (e) { showToast("error", `Failed to load data: ${apiErrorMsg(e)}`); } })(); }, []);

  async function load() {
    const [tRes, uRes, cRes] = await Promise.all([
      api.get("/tasks"), api.get("/users"), api.get("/categories")
    ]);
    setTasks(tRes.data.data);
    setUsers(uRes.data.data);
    setCategories(cRes.data.data);
  }

  const handleOpenCreate = () => {
    setEditing(null);
    setForm({ title: "", description: "", assignee_id: "", category_id: "", deadline: "", stage: "Backlog" });
    setOpen(true);
  };

  const handleEdit = (t) => {
    setEditing(t);
    const formattedDeadline = t.deadline ? new Date(t.deadline).toISOString().split("T")[0] : "";
    setForm({
      title: t.title,
      description: t.description || "",
      assignee_id: t.assignee_id || "",
      category_id: t.category_id || "",
      deadline: formattedDeadline,
      stage: t.stage
    });
    setOpen(true);
  };

  const deleteTasks = async (items) => {
    try {
      await Promise.all(items.map(t => api.delete(`/tasks/${t.id}`)));
      await load();
      setSelectedIds((prev) => prev.filter(id => !items.some(t => t.id === id)));
      setExpandedId((prev) => (items.some(t => t.id === prev) ? null : prev));
      showToast("success", items.length === 1 ? "Task deleted." : `${items.length} tasks deleted.`);
    } catch (e) { showToast("error", `Failed to delete: ${apiErrorMsg(e)}`); }
  };

  const confirmDelete = async () => { const items = confirm.items; closeConfirm(); await deleteTasks(items); };

  const handleSubmit = async () => {
    try {
      const cleanedData = cleanForm(form);
      if (editing) {
        await api.put(`/tasks/${editing.id}`, cleanedData);
        showToast("success", "Task updated.");
      } else {
        await api.post("/tasks", cleanedData);
        showToast("success", "Task created.");
      }
      await load();
      setOpen(false);
    } catch (e) { showToast("error", `Failed to save: ${apiErrorMsg(e)}`); }
  };

  // Keyboard shortcuts (Esc to close, Ctrl/Cmd+Enter to save)
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handleSubmit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, form]);

  const getUser = (id) => users.find(u => u.id === id);
  const getUserLabel = (id) => { const u = getUser(id); return u ? `${u.name} ${u.lastname}` : "Unassigned"; };
  const getCategory = (id) => categories.find(c => c.id === id);
  const getCategoryColor = (id) => getCategory(id)?.color || "#6c4ddf";

  // Sorting logic
  const sortedTasks = [...tasks].sort((a, b) => {
    if (orderKey === "id") return compareAsc(Number(a.id), Number(b.id));
    if (orderKey === "category") {
      const an = (getCategory(a.category_id)?.name || "").toLowerCase();
      const bn = (getCategory(b.category_id)?.name || "").toLowerCase();
      return compareAsc(an, bn);
    }
    if (orderKey === "user") {
      const au = getUser(a.assignee_id); const bu = getUser(b.assignee_id);
      const an = au ? `${au.name} ${au.lastname}`.toLowerCase() : "";
      const bn = bu ? `${bu.name} ${bu.lastname}`.toLowerCase() : "";
      return compareAsc(an, bn);
    }
    if (orderKey === "stage") {
      const an = (a.stage || "").toLowerCase();
      const bn = (b.stage || "").toLowerCase();
      return compareAsc(an, bn);
    }
    return 0;
  });

  const isSelected = (id) => selectedIds.includes(id);
  const toggleSelect = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  // Handle background click to deselect
  const handleBackgroundClick = () => {
    if (selectedIds.length > 0) {
      setSelectedIds([]);
      setExpandedId(null);
    }
  };

  // ---------- Header (responsive order) ----------
  const DesktopHeader = () => (
    <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} sx={{ px: { xs: 1, md: 0 } }} onClick={(e) => e.stopPropagation()}>
      <Typography variant="h5" fontWeight={800}>All Tasks</Typography>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel id="sort-label">Sort by (A→Z)</InputLabel>
          <Select
            labelId="sort-label"
            label="Sort by (A→Z)"
            value={orderKey}
            onChange={(e) => setOrderKey(e.target.value)}
            sx={{
              "& .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
              "&:hover .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
              "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" }
            }}
          >
            <MenuItem value="id">ID</MenuItem>
            <MenuItem value="category">Category</MenuItem>
            <MenuItem value="user">User</MenuItem>
            <MenuItem value="stage">Stage</MenuItem>
          </Select>
        </FormControl>

        {selectedIds.length > 0 && (
          <Chip label={`${selectedIds.length} selected`} size="small" sx={{ border: "0.5px solid", borderColor: "divider", bgcolor: "transparent" }} />
        )}

        {selectedIds.length === 1 && (
          <Button
            variant="outlined"
            startIcon={<Edit />}
            onClick={() => { const t = sortedTasks.find(x => x.id === selectedIds[0]); if (t) handleEdit(t); }}
            sx={{ borderWidth: "0.5px" }}
          >
            Edit
          </Button>
        )}

        {selectedIds.length > 0 && (
          <Button
            variant="outlined"
            color="error"
            startIcon={<Delete />}
            onClick={() => openConfirm(sortedTasks.filter(x => selectedIds.includes(x.id)))}
            sx={{ borderWidth: "0.5px" }}
          >
            Delete
          </Button>
        )}

        <Button variant="contained" startIcon={<Add />} onClick={handleOpenCreate}>New Task</Button>
      </Box>
    </Box>
  );

  const MobileHeader = () => (
    <Box sx={{ px: 1, mb: 2 }} onClick={(e) => e.stopPropagation()}>
      <Typography variant="h5" fontWeight={800} sx={{ mb: 1 }}>All Tasks</Typography>

      <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
        {selectedIds.length === 1 && (
          <Button
            variant="outlined"
            startIcon={<Edit />}
            fullWidth
            onClick={() => { const t = sortedTasks.find(x => x.id === selectedIds[0]); if (t) handleEdit(t); }}
            sx={{ borderWidth: "0.5px" }}
          >
            Edit
          </Button>
        )}

        {selectedIds.length > 0 && (
          <Button
            variant="outlined"
            color="error"
            startIcon={<Delete />}
            fullWidth
            onClick={() => openConfirm(sortedTasks.filter(x => selectedIds.includes(x.id)))}
            sx={{ borderWidth: "0.5px" }}
          >
            Delete
          </Button>
        )}

        <Button variant="contained" startIcon={<Add />} fullWidth onClick={handleOpenCreate}>
          New
        </Button>
      </Box>

      <FormControl size="small" fullWidth sx={{ mt: 1.5 }}>
        <InputLabel id="sort-label-m">Sort by (A→Z)</InputLabel>
        <Select
          labelId="sort-label-m"
          label="Sort by (A→Z)"
          value={orderKey}
          onChange={(e) => setOrderKey(e.target.value)}
          sx={{
            "& .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
            "&:hover .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" }
          }}
        >
          <MenuItem value="id">ID</MenuItem>
          <MenuItem value="category">Category</MenuItem>
          <MenuItem value="user">User</MenuItem>
          <MenuItem value="stage">Stage</MenuItem>
        </Select>
      </FormControl>
    </Box>
  );

  return (
    <Box
      sx={{ p: { xs: 0, sm: 0, md: 0 }, minHeight: '80vh' }}
      onClick={handleBackgroundClick}
    >
      {isMobile ? <MobileHeader /> : <DesktopHeader />}

      <Grid container spacing={2} sx={{ px: { xs: 1, md: 0 } }}>
        {sortedTasks.map((t) => {
          const cat = getCategory(t.category_id);
          const catColor = getCategoryColor(t.category_id);
          const assignee = getUser(t.assignee_id);
          const expanded = expandedId === t.id;
          const selected = isSelected(t.id);

          return (
            <Grid key={t.id} item xs={12} sm={6} md={4} lg={3}>
              <Card
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.ctrlKey || e.metaKey) {
                    toggleSelect(t.id);
                  } else {
                    toggleSelect(t.id);
                    setExpandedId(expanded ? null : t.id);
                  }
                }}
                sx={(theme) => ({
                  position: "relative",
                  p: 2,
                  minHeight: 190,
                  display: "flex",
                  flexDirection: "column",
                  gap: 0.75,
                  border: "0.5px solid",
                  borderColor: selected ? theme.palette.primary.main : "divider",
                  borderRadius: .5,
                  boxShadow: selected
                    ? `0 0 0 2px ${alpha(theme.palette.primary.main, 0.35)}, 0px 6px 18px rgba(0,0,0,0.08)`
                    : (expanded ? 6 : 2),
                  backgroundColor: selected
                    ? alpha(theme.palette.primary.main, 0.03)
                    : theme.palette.background.paper,
                  transition: "box-shadow 140ms ease, transform 140ms ease, border-color 120ms ease, background-color 120ms ease",
                  "&:hover": { boxShadow: selected ? `0 0 0 2px ${alpha(theme.palette.primary.main, 0.35)}, 0px 10px 22px rgba(0,0,0,0.10)` : 4, transform: "translateY(-1px)" },
                  cursor: "pointer",
                  "&::before": { content: '""', position: "absolute", left: 0, top: 0, bottom: 0, width: 6, backgroundColor: catColor, borderTopLeftRadius: 8, borderBottomLeftRadius: 8 }
                })}
              >
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                  <Box sx={(theme) => ({ border: "2px solid", borderColor: stageBorderColor(t.stage, theme), px: 1, py: 0.25, borderRadius: 1, fontSize: "0.72rem", fontWeight: 800, letterSpacing: "0.02em" })}>{t.stage}</Box>
                  <Box sx={{ border: "2px solid", borderColor: catColor, px: 1, py: 0.25, borderRadius: 1, fontSize: "0.72rem", fontWeight: 800, letterSpacing: "0.02em" }}>{cat?.name || "No Category"}</Box>
                </Box>

                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                  <Typography variant="subtitle2" fontWeight={800} letterSpacing="-0.015em" sx={{ lineHeight: 1.25 }}>
                    {t.title}
                  </Typography>
                  <Chip label={`#${t.id}`} size="small" sx={{ fontSize: 10, fontWeight: 700, bgcolor: "action.selected", color: "text.secondary" }} />
                </Box>

                {t.description && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mt: 0.25, ...(expanded ? {} : { display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}
                  >
                    {t.description}
                  </Typography>
                )}

                <Box sx={{ mt: 1, display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 1 }}>
                  <Stack direction="row" spacing={1} alignItems="center">
                    {assignee ? (
                      <Avatar sx={{ width: 26, height: 26, bgcolor: "primary.main", fontSize: "0.75rem" }}>{initialsOf(assignee.name, assignee.lastname)}</Avatar>
                    ) : (
                      <Avatar sx={{ width: 26, height: 26, bgcolor: "action.disabledBackground", fontSize: "0.75rem", color: "text.secondary" }}>?</Avatar>
                    )}
                    {expanded && assignee && (<Typography variant="body2" fontWeight={700}>{assignee.name} {assignee.lastname}</Typography>)}
                    {expanded && !assignee && (<Typography variant="body2" color="text.secondary">Unassigned</Typography>)}
                  </Stack>

                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <NumbersIcon sx={{ fontSize: 18, opacity: 0.7 }} />
                      <Typography variant="body2" fontWeight={700}>
                        {getPoints(t) ?? "-"}
                      </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      <CalendarMonthIcon sx={{ fontSize: 18, opacity: 0.7 }} />
                      <Typography variant="body2" fontWeight={700}>
                        {t.deadline ? new Date(t.deadline).toLocaleDateString() : "N/A"}
                      </Typography>
                    </Stack>
                  </Stack>
                </Box>

                <Collapse in={expanded} timeout="auto" unmountOnExit>
                  <Divider sx={{ my: 1.25 }} />
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <Typography variant="caption" color="text.secondary">Stage</Typography>
                      <Typography variant="body2" fontWeight={700}>{t.stage}</Typography>
                    </Grid>

                    <Grid item xs={12} sm={6}>
                      <Typography variant="caption" color="text.secondary">Category</Typography>
                      <Typography variant="body2" fontWeight={700}>{cat?.name || "No Category"}</Typography>
                    </Grid>

                    <Grid item xs={12} sm={6}>
                      <Typography variant="caption" color="text.secondary">Assignee</Typography>
                      <Typography variant="body2" fontWeight={700}>{getUserLabel(t.assignee_id)}</Typography>
                    </Grid>

                    <Grid item xs={6} sm={3}>
                      <Typography variant="caption" color="text.secondary">Points</Typography>
                      <Typography variant="body2" fontWeight={700}>
                        {getPoints(t) ?? "-"}
                      </Typography>
                    </Grid>

                    <Grid item xs={6} sm={3}>
                      <Typography variant="caption" color="text.secondary">Deadline</Typography>
                      <Typography variant="body2" fontWeight={700}>{t.deadline ? new Date(t.deadline).toLocaleDateString() : "N/A"}</Typography>
                    </Grid>

                    {t.description && (
                      <Grid item xs={12}>
                        <Typography variant="caption" color="text.secondary">Description</Typography>
                        <Typography variant="body2" sx={{ mt: 0.25 }}>{t.description}</Typography>
                      </Grid>
                    )}
                  </Grid>

                  <Box sx={{ mt: 1.5, display: "flex", justifyContent: "flex-end", gap: 1 }}>
                    <Tooltip title="Edit">
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={(e) => { e.stopPropagation(); handleEdit(t); }}
                        sx={{ borderWidth: "0.5px" }}
                      >
                        <Edit fontSize="small" sx={{ mr: 0.75 }} />Edit
                      </Button>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <Button
                        variant="outlined"
                        color="error"
                        size="small"
                        onClick={(e) => { e.stopPropagation(); openConfirm(t); }}
                        sx={{ borderWidth: "0.5px" }}
                      >
                        <Delete fontSize="small" sx={{ mr: 0.75 }} />Delete
                      </Button>
                    </Tooltip>
                  </Box>
                </Collapse>
              </Card>
            </Grid>
          );
        })}

        {sortedTasks.length === 0 && (
          <Grid item xs={12}>
            <Card sx={{ p: 4, boxShadow: 0, border: "1px dashed", borderColor: "divider", borderRadius: 2, textAlign: "center", color: "text.disabled" }}>
              No tasks found.
            </Card>
          </Grid>
        )}
      </Grid>

      {/* --------- Composer Dialog --------- */}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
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
        onClick={(e) => e.stopPropagation()}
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
          <IconButton aria-label="Close" onClick={() => setOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </Box>

        <DialogContent sx={{ p: 2.5 }}>
          <Stack spacing={2}>
            <TextField
              label="Title"
              placeholder="Short, descriptive title"
              fullWidth
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              InputProps={{ sx: { fontWeight: 800, letterSpacing: "-0.01em" } }}
            />

            <TextField
              label="Description"
              placeholder="Add details that help your team understand the work"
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
                    {STAGE_OPTIONS.map((s) => (
                      <MenuItem key={s} value={s}>
                        {s}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                {/* show derived points under stage */}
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
              <Button onClick={() => setOpen(false)} color="inherit">Cancel</Button>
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
        TransitionComponent={Transition}
        keepMounted
        onClose={closeConfirm}
        maxWidth="sm"
        fullWidth
        PaperProps={{ sx: { borderRadius: .8, p: 0.5 } }}
        onClick={(e) => e.stopPropagation()}
      >
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <WarningAmber color="warning" />
          Confirm deletion
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body1" sx={{ mb: 1 }}>
            {confirm.items.length === 1
              ? `Are you sure you want to delete this task?`
              : `Are you sure you want to delete these ${confirm.items.length} tasks?`}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
            This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={closeConfirm} color="inherit" sx={{ mr: 1 }}>Cancel</Button>
          <Button variant="contained" color="error" startIcon={<Delete />} onClick={confirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>

      {/* --------- Snackbar / Toast --------- */}
      <Snackbar open={toast.open} autoHideDuration={3000} onClose={closeToast} anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert onClose={closeToast} severity={toast.severity} variant="filled" elevation={6} sx={{ minWidth: 260, borderRadius: 2 }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
