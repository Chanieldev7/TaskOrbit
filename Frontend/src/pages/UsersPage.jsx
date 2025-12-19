import React, { useEffect, useState } from "react";
import {
  Box, Typography, Button, Card, Table, TableHead, TableRow, TableCell, TableBody,
  IconButton, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Avatar,
  Stack, Snackbar, Alert, Slide, Tooltip, Grid, FormControl, InputLabel, Select, MenuItem,
  Chip, useMediaQuery
} from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { Add, WarningAmber, Close as CloseIcon, EditRounded, DeleteRounded, Edit, Delete } from "@mui/icons-material";
import { api } from "../api";

// ---------- Helpers ----------
const initialsOf = (name = "", lastname = "") =>
  `${(name?.[0] || "").toUpperCase()}${(lastname?.[0] || "").toUpperCase()}`;

const Transition = React.forwardRef(function Transition(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

// Ascending order (A -> Z / 1 -> 9)
const compareAsc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export default function UsersPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [users, setUsers] = useState([]);

  // Form states
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", lastname: "", email: "" });

  // UI states
  const [toast, setToast] = useState({ open: false, severity: "success", message: "" });

  // Confirm Delete Dialog (Massive)
  const [confirm, setConfirm] = useState({ open: false, items: [] });

  const [orderKey, setOrderKey] = useState("id");

  // State for multiple selection
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      // Load users + story points stats (tied to users)
      const [uRes, spRes] = await Promise.all([
        api.get("/users"),
        api.get("/stats/storypoints-by-user", { params: { include_unassigned: 0, include_done: 1 } }),
      ]);

      const spRows = spRes?.data?.data || [];
      const spMap = new Map(spRows.map(r => [Number(r.user_id), r]));

      const merged = (uRes?.data?.data || []).map((u) => {
        const s = spMap.get(Number(u.id));
        return {
          ...u,
          sp_total: Number(s?.total_points ?? 0),
          sp_by_stage: s?.points_by_stage || {
            Backlog: 0,
            "In Progress": 0,
            Review: 0,
            Done: 0
          }
        };
      });

      setUsers(merged);
    } catch (e) {
      console.error(e?.response?.data || e);
      showToast("error", "Error loading users / story points");
    }
  }

  const showToast = (severity, message) => setToast({ open: true, severity, message });
  const closeToast = (_, reason) => { if (reason === "clickaway") return; setToast((t) => ({ ...t, open: false })); };

  // Selection helpers
  const isSelected = (id) => selectedIds.includes(id);
  const toggleSelect = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  // Confirm Delete Dialog (Massive)
  const openConfirm = (items) => setConfirm({ open: true, items: Array.isArray(items) ? items : [items] });
  const closeConfirm = () => setConfirm({ open: false, items: [] });

  const handleOpenCreate = () => {
    setEditing(null);
    setForm({ name: "", lastname: "", email: "" });
    setOpen(true);
  };

  const handleEdit = (u) => {
    setEditing(u);
    setForm({ name: u.name || "", lastname: u.lastname || "", email: u.email || "" });
    setOpen(true);
  };

  const handleSubmit = async () => {
    try {
      if (editing) {
        await api.put(`/users/${editing.id}`, form);
        showToast("success", "User updated.");
      } else {
        await api.post("/users", form);
        showToast("success", "User created.");
      }
      await load();
      setOpen(false);
    } catch (e) {
      console.error(e?.response?.data || e);
      showToast("error", e?.response?.data?.message || e?.message || "Error saving user");
    }
  };

  // Mass deletion logic
  const deleteUsers = async (items) => {
    try {
      await Promise.all(items.map(u => api.delete(`/users/${u.id}`)));
      await load();
      setSelectedIds((prev) => prev.filter(id => !items.some(u => u.id === id)));
      showToast("success", items.length === 1 ? "User deleted." : `${items.length} users deleted.`);
    } catch (e) {
      console.error(e?.response?.data || e);
      showToast("error", e?.response?.data?.message || "Can't delete user (maybe has tasks assigned)");
    }
  };

  const handleConfirmDelete = async () => {
    const items = confirm.items;
    closeConfirm();
    await deleteUsers(items);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handleSubmit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, form]);

  // Sorting A -> Z
  const sortedUsers = [...users].sort((a, b) => {
    if (orderKey === "id") return compareAsc(Number(a.id), Number(b.id));
    if (orderKey === "name") {
      const an = `${a.name || ""} ${a.lastname || ""}`.toLowerCase();
      const bn = `${b.name || ""} ${b.lastname || ""}`.toLowerCase();
      return compareAsc(an, bn);
    }
    if (orderKey === "email") {
      const ae = (a.email || "").toLowerCase();
      const be = (b.email || "").toLowerCase();
      return compareAsc(ae, be);
    }
    if (orderKey === "sp") {
      // Desc by points (most useful)
      return Number(b.sp_total || 0) - Number(a.sp_total || 0);
    }
    return 0;
  });

  // --- Desktop Header ---
  const DesktopHeader = () => (
    <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} sx={{ px: { xs: 1, md: 0 } }}>
      <Typography variant="h5" fontWeight={800}>Users</Typography>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel id="sort-label">Sort by</InputLabel>
          <Select
            labelId="sort-label"
            label="Sort by"
            value={orderKey}
            onChange={(e) => setOrderKey(e.target.value)}
            sx={{
              "& .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
              "&:hover .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
              "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" }
            }}
          >
            <MenuItem value="id">ID</MenuItem>
            <MenuItem value="name">Name (A→Z)</MenuItem>
            <MenuItem value="email">Email (A→Z)</MenuItem>
            <MenuItem value="sp">Story Points (high→low)</MenuItem>
          </Select>
        </FormControl>

        {/* Selection Chip */}
        {selectedIds.length > 0 && (
          <Chip label={`${selectedIds.length} selected`} size="small" sx={{ border: "0.5px solid", borderColor: "divider", bgcolor: "transparent" }} />
        )}

        {/* Edit Button: Only if exactly 1 is selected */}
        {selectedIds.length === 1 && (
          <Button
            variant="outlined"
            startIcon={<Edit />}
            onClick={() => { const u = sortedUsers.find(x => x.id === selectedIds[0]); if (u) handleEdit(u); }}
            sx={{ borderWidth: "0.5px" }}
          >
            Edit
          </Button>
        )}

        {/* Delete Button: If 1 or more are selected */}
        {selectedIds.length > 0 && (
          <Button
            variant="outlined"
            color="error"
            startIcon={<Delete />}
            onClick={() => openConfirm(sortedUsers.filter(x => selectedIds.includes(x.id)))}
            sx={{ borderWidth: "0.5px" }}
          >
            Delete
          </Button>
        )}

        <Button variant="contained" startIcon={<Add />} onClick={handleOpenCreate}>
          Add User
        </Button>
      </Box>
    </Box>
  );

  // --- Mobile Header ---
  const MobileHeader = () => (
    <Box sx={{ px: 1, mb: 2 }}>
      <Typography variant="h5" fontWeight={800} sx={{ mb: 1 }}>Users</Typography>

      {/* Mobile Dynamic Toolbar */}
      <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
        {selectedIds.length === 1 && (
          <Button
            variant="outlined"
            startIcon={<Edit />}
            fullWidth
            onClick={() => { const u = sortedUsers.find(x => x.id === selectedIds[0]); if (u) handleEdit(u); }}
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
            onClick={() => openConfirm(sortedUsers.filter(x => selectedIds.includes(x.id)))}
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
        <InputLabel id="sort-label-m">Sort by</InputLabel>
        <Select
          labelId="sort-label-m"
          label="Sort by"
          value={orderKey}
          onChange={(e) => setOrderKey(e.target.value)}
          sx={{
            "& .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
            "&:hover .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: "0.5px" }
          }}
        >
          <MenuItem value="id">ID</MenuItem>
          <MenuItem value="name">Name (A→Z)</MenuItem>
          <MenuItem value="email">Email (A→Z)</MenuItem>
          <MenuItem value="sp">Story Points (high→low)</MenuItem>
        </Select>
      </FormControl>
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 0, md: 0 } }}>
      {isMobile ? <MobileHeader /> : <DesktopHeader />}

      <Card sx={{ borderRadius: 0.6, boxShadow: 2, border: "1px solid", borderColor: "divider", mx: { xs: 1, md: 0 } }}>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="medium">
            <TableHead>
              <TableRow sx={{ "& > th": { fontWeight: 800, bgcolor: "background.default" } }}>
                <TableCell width={56}></TableCell>
                <TableCell>Name</TableCell>
                <TableCell>Email</TableCell>

                {/* NEW: SP column */}
                <TableCell width={160}>SP</TableCell>

                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedUsers.map((u) => {
                const selected = isSelected(u.id);

                const byStage = u.sp_by_stage || {
                  Backlog: 0, "In Progress": 0, Review: 0, Done: 0
                };

                const tooltip = (
                  <Box sx={{ p: 0.5 }}>
                    <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 0.5 }}>
                      Story Points
                    </Typography>
                    <Typography variant="caption" display="block">Backlog: <b>{byStage.Backlog ?? 0}</b></Typography>
                    <Typography variant="caption" display="block">In Progress: <b>{byStage["In Progress"] ?? 0}</b></Typography>
                    <Typography variant="caption" display="block">Review: <b>{byStage.Review ?? 0}</b></Typography>
                    <Typography variant="caption" display="block">Done: <b>{byStage.Done ?? 0}</b></Typography>
                  </Box>
                );

                return (
                  <TableRow
                    key={u.id}
                    hover
                    onClick={() => { toggleSelect(u.id); }}
                    sx={{
                      cursor: "pointer",
                      bgcolor: selected ? (theme) => alpha(theme.palette.primary.main, 0.08) : "inherit",
                      "&.MuiTableRow-hover:hover": {
                        bgcolor: selected ? (theme) => alpha(theme.palette.primary.main, 0.12) : undefined
                      }
                    }}
                  >
                    <TableCell>
                      <Avatar sx={{ width: 32, height: 32, bgcolor: "primary.main", fontSize: "0.9rem" }}>
                        {initialsOf(u.name, u.lastname)}
                      </Avatar>
                    </TableCell>

                    <TableCell>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="subtitle2" fontWeight={800}>{u.name} {u.lastname}</Typography>
                        <Chip label={`#${u.id}`} size="small" sx={{ fontSize: 10, fontWeight: 700, bgcolor: "action.selected", color: "text.secondary" }} />
                      </Stack>
                    </TableCell>

                    <TableCell>{u.email}</TableCell>

                    {/* NEW: SP chip + breakdown tooltip */}
                    <TableCell>
                      <Tooltip title={tooltip} placement="top" arrow>
                        <Chip
                          label={`${Number(u.sp_total || 0)} pts`}
                          size="small"
                          color="info"
                          sx={{
                            fontWeight: 800,
                            cursor: "help",
                            borderRadius: "0.68rem"
                          }}
                        />
                      </Tooltip>
                    </TableCell>

                    <TableCell align="right">
                      <Tooltip title="Edit">
                        <IconButton size="small" onClick={(e) => { e.stopPropagation(); handleEdit(u); }}>
                          <EditRounded fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); openConfirm(u); }}>
                          <DeleteRounded fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}

              {sortedUsers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.disabled" }}>
                    No users found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Box>
      </Card>

      {/* --- Create/Edit Dialog --- */}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm"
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
          display: "flex", alignItems: "center", gap: 1
        }}>
          <Typography variant="h6" fontWeight={800} letterSpacing="-0.01em" sx={{ flexGrow: 1 }}>
            {editing ? "Edit User" : "Add User"}
          </Typography>
          <IconButton aria-label="Close" onClick={() => setOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </Box>

        <DialogContent sx={{ p: 2.5 }}>
          <Stack spacing={2}>
            <Grid container spacing={1.5}>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="First Name"
                  fullWidth required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  label="Last Name"
                  fullWidth
                  value={form.lastname}
                  onChange={(e) => setForm({ ...form, lastname: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  label="Email Address"
                  type="email"
                  fullWidth required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Grid>
            </Grid>
            <Typography variant="caption" color="text.secondary">
              Tip: Press <strong>Ctrl/⌘+Enter</strong> to {editing ? "save changes" : "create"}.
            </Typography>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ p: 2, borderTop: "1px solid", borderColor: "divider" }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", width: "100%", gap: 1 }}>
            <Button onClick={() => setOpen(false)} color="inherit">Cancel</Button>
            <Button variant="contained" onClick={handleSubmit} disabled={!form.name || !form.email}>
              {editing ? "Save Changes" : "Add User"}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>

      {/* --- Confirm Delete Dialog (Massive) --- */}
      <Dialog open={confirm.open} TransitionComponent={Transition} keepMounted onClose={closeConfirm} maxWidth="xs" fullWidth
        PaperProps={{ sx: { borderRadius: 1.2 } }}>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <WarningAmber color="warning" /> Confirm deletion
        </DialogTitle>
        <DialogContent dividers>
          <Typography>
            {confirm.items.length === 1
              ? <>Are you sure you want to delete <strong>{confirm.items[0].name} {confirm.items[0].lastname}</strong>?</>
              : <>Are you sure you want to delete these <strong>{confirm.items.length} users</strong>?</>
            }
            <br />
            <Typography component="span" variant="caption" color="text.secondary">
              This action cannot be undone.
            </Typography>
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={closeConfirm} color="inherit">Cancel</Button>
          <Button variant="contained" color="error" startIcon={<DeleteRounded />} onClick={handleConfirmDelete}>Delete</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={3000} onClose={closeToast} anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert onClose={closeToast} severity={toast.severity} variant="filled" elevation={6} sx={{ minWidth: 260, borderRadius: 2 }}>
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
