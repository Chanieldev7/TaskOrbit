import React, { useEffect, useState } from "react";
import {
  Box, Typography, Button, Card, Table, TableHead, TableRow, TableCell, TableBody,
  IconButton, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Chip,
  Snackbar, Alert, Slide, Tooltip, FormControl, InputLabel, Select, MenuItem,
  useMediaQuery
} from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { Add, EditRounded, DeleteRounded, WarningAmber, Colorize, Close as CloseIcon, Edit, Delete } from "@mui/icons-material";
import { api } from "../api";

const Transition = React.forwardRef(function Transition(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

// ASC Order (A -> Z / 1 -> 9)
const compareAsc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export default function CategoriesPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const [categories, setCategories] = useState([]);

  // Form States
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", color: "#6c4ddf" });

  // UI States
  const [toast, setToast] = useState({ open: false, severity: "success", message: "" });

  // Confirm Dialog
  const [confirm, setConfirm] = useState({ open: false, items: [] });

  // sort: "id" | "name" | "color"
  const [orderKey, setOrderKey] = useState("id");

  // Selection State
  const [selectedIds, setSelectedIds] = useState([]);

  const showToast = (severity, message) => setToast({ open: true, severity, message });
  const closeToast = (_, reason) => { if (reason === "clickaway") return; setToast((t) => ({ ...t, open: false })); };

  // Selection Helpers
  const isSelected = (id) => selectedIds.includes(id);
  const toggleSelect = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));

  // Confirm Helpers
  const openConfirm = (items) => setConfirm({ open: true, items: Array.isArray(items) ? items : [items] });
  const closeConfirm = () => setConfirm({ open: false, items: [] });

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const res = await api.get("/categories");
      setCategories(res.data.data);
    } catch (e) {
      showToast("error", "Error loading categories");
    }
  }

  const handleOpenCreate = () => {
    setEditing(null);
    setForm({ name: "", color: "#6c4ddf" });
    setOpen(true);
  };

  const handleEdit = (cat) => {
    setEditing(cat);
    setForm({ name: cat.name, color: cat.color });
    setOpen(true);
  };

  const handleSubmit = async () => {
    try {
      if (editing) await api.put(`/categories/${editing.id}`, form);
      else await api.post("/categories", form);
      await load();
      setOpen(false);
      showToast("success", editing ? "Category updated." : "Category created.");
    } catch (e) {
      console.error(e.response?.data || e);
      showToast("error", e?.response?.data?.message || "Error saving category");
    }
  };

  // Mass deletion logic
  const deleteCategories = async (items) => {
    try {
      await Promise.all(items.map(c => api.delete(`/categories/${c.id}`)));
      await load();
      setSelectedIds((prev) => prev.filter(id => !items.some(c => c.id === id)));
      showToast("success", items.length === 1 ? "Category deleted." : `${items.length} categories deleted.`);
    } catch (e) {
      console.error(e.response?.data || e);
      showToast("error", e?.response?.data?.message || "Cannot delete category (maybe has tasks assigned)");
    }
  };

  const handleConfirmDelete = async () => {
    const items = confirm.items;
    closeConfirm();
    await deleteCategories(items);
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

  // Sorting A->Z
  const sortedCategories = [...categories].sort((a, b) => {
    if (orderKey === "id") return compareAsc(Number(a.id), Number(b.id));
    if (orderKey === "name") {
      const an = (a.name || "").toLowerCase();
      const bn = (b.name || "").toLowerCase();
      return compareAsc(an, bn);
    }
    if (orderKey === "color") {
      const ac = (a.color || "").toLowerCase();
      const bc = (b.color || "").toLowerCase();
      return compareAsc(ac, bc);
    }
    return 0;
  });

  // Desktop Header
  const DesktopHeader = () => (
    <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} sx={{ px: { xs: 1, md: 0 } }}>
      <Typography variant="h5" fontWeight={800}>Categories</Typography>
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
            <MenuItem value="name">Name</MenuItem>
            <MenuItem value="color">Color</MenuItem>
          </Select>
        </FormControl>

        {/* Chip Selection */}
        {selectedIds.length > 0 && (
          <Chip label={`${selectedIds.length} selected`} size="small" sx={{ border: "0.5px solid", borderColor: "divider", bgcolor: "transparent" }} />
        )}

        {/* Edit Button: Only if 1 selected */}
        {selectedIds.length === 1 && (
          <Button
            variant="outlined"
            startIcon={<Edit />}
            onClick={() => { const c = sortedCategories.find(x => x.id === selectedIds[0]); if (c) handleEdit(c); }}
            sx={{ borderWidth: "0.5px" }}
          >
            Edit
          </Button>
        )}

        {/* Delete Button: If 1 or more selected */}
        {selectedIds.length > 0 && (
          <Button
            variant="outlined"
            color="error"
            startIcon={<Delete />}
            onClick={() => openConfirm(sortedCategories.filter(x => selectedIds.includes(x.id)))}
            sx={{ borderWidth: "0.5px" }}
          >
            Delete
          </Button>
        )}

        <Button variant="contained" startIcon={<Add />} onClick={handleOpenCreate}>
          Add Category
        </Button>
      </Box>
    </Box>
  );

  const MobileHeader = () => (
    <Box sx={{ px: 1, mb: 2 }}>
      {/* 1) Title */}
      <Typography variant="h5" fontWeight={800} sx={{ mb: 1 }}>Categories</Typography>

      {/* 2) Mobile Buttons */}
      <Box sx={{ display: "flex", gap: 1, mb: 1 }}>
        {selectedIds.length === 1 && (
          <Button
            variant="outlined"
            startIcon={<Edit />}
            fullWidth
            onClick={() => { const c = sortedCategories.find(x => x.id === selectedIds[0]); if (c) handleEdit(c); }}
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
            onClick={() => openConfirm(sortedCategories.filter(x => selectedIds.includes(x.id)))}
            sx={{ borderWidth: "0.5px" }}
          >
            Delete
          </Button>
        )}

        <Button variant="contained" startIcon={<Add />} fullWidth onClick={handleOpenCreate}>
          New
        </Button>
      </Box>

      {/* 3) Sort */}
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
          <MenuItem value="name">Name</MenuItem>
          <MenuItem value="color">Color</MenuItem>
        </Select>
      </FormControl>
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 0, md: 0 } }}>
      {isMobile ? <MobileHeader /> : <DesktopHeader />}

      <Card sx={{ borderRadius: .6, boxShadow: 2, border: "1px solid", borderColor: "divider", mx: { xs: 1, md: 0 } }}>
        <Box sx={{ overflowX: "auto" }}>
          <Table>
            <TableHead>
              <TableRow sx={{ "& > th": { fontWeight: 800, bgcolor: "background.default" } }}>
                <TableCell>Name</TableCell>
                <TableCell>Color</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedCategories.map((c) => {
                const selected = isSelected(c.id);
                return (
                  <TableRow
                    key={c.id}
                    hover
                    onClick={() => toggleSelect(c.id)}
                    sx={{
                      cursor: "pointer",
                      bgcolor: selected ? (theme) => alpha(theme.palette.primary.main, 0.08) : "inherit",
                      "&.MuiTableRow-hover:hover": {
                        bgcolor: selected ? (theme) => alpha(theme.palette.primary.main, 0.12) : undefined
                      }
                    }}
                  >
                    <TableCell>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                        <Chip label={c.name} sx={{ bgcolor: `${c.color}1A`, color: c.color, fontWeight: 600 }} />
                        {/* Chip con #ID */}
                        <Chip label={`#${c.id}`} size="small" sx={{ fontSize: 10, fontWeight: 700, bgcolor: "action.selected", color: "text.secondary" }} />
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Box display="flex" alignItems="center" gap={1}>
                        <Box sx={{ width: 16, height: 16, borderRadius: "50%", bgcolor: c.color, border: "1px solid grey" }} />
                        <Typography variant="body2">{c.color}</Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="right">
                      {/* Individual Buttons */}
                      <Tooltip title="Edit">
                        <IconButton size="small" onClick={(e) => { e.stopPropagation(); handleEdit(c); }}>
                          <EditRounded fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton size="small" color="error" onClick={(e) => { e.stopPropagation(); openConfirm(c); }}>
                          <DeleteRounded fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                );
              })}
              {sortedCategories.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} align="center" sx={{ py: 4, color: "text.disabled" }}>
                    No categories found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Box>
      </Card>

      {/* Modern Category Dialog */}
      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs"
        PaperProps={{
          sx: (theme) => ({
            borderRadius: 2,
            overflow: "hidden",
            boxShadow: "0 12px 40px rgba(0,0,0,0.18)",
            border: `1px solid ${theme.palette.divider}`
          })
        }}>
        <Box sx={{
          px: 2.25, py: 1.5,
          background: (theme) => `linear-gradient(180deg, ${alpha(theme.palette.primary.main, .18)} 0%, ${alpha(theme.palette.background.paper, 0.4)} 100%)`,
          borderBottom: "1px solid",
          borderColor: "divider",
          display: "flex", alignItems: "center", gap: 1
        }}>
          <Typography variant="h6" fontWeight={800} sx={{ flexGrow: 1 }}>
            {editing ? "Edit Category" : "Add Category"}
          </Typography>
          <IconButton aria-label="Close" onClick={() => setOpen(false)} size="small">
            <CloseIcon />
          </IconButton>
        </Box>

        <DialogContent sx={{ p: 2.5 }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              label="Category Name"
              fullWidth
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />

            <Box display="flex" flexDirection="column" gap={2}>
              <Typography variant="subtitle2" fontWeight={700}>Color</Typography>
              <Box display="flex" alignItems="center" gap={2}>
                <Button
                  variant="outlined"
                  component="label"
                  startIcon={<Colorize />}
                  sx={{
                    borderColor: form.color,
                    color: form.color,
                    borderRadius: 2,
                    "&:hover": { borderColor: form.color, bgcolor: `${form.color}1A` }
                  }}
                >
                  <Box sx={{ width: 24, height: 24, borderRadius: "50%", bgcolor: form.color, border: "2px solid white", boxShadow: "0 0 0 1px grey" }} />
                  <input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} style={{ position: "absolute", opacity: 0, width: 0, height: 0 }} />
                </Button>
                <TextField label="Hex Code" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} sx={{ width: "50%" }} />
              </Box>
            </Box>

            <Typography variant="caption" color="text.secondary">
              Tip: Press <strong>Ctrl/⌘+Enter</strong> to {editing ? "save changes" : "create"}.
            </Typography>
          </Box>
        </DialogContent>

        <DialogActions sx={{ p: 2, borderTop: "1px solid", borderColor: "divider" }}>
          <Button onClick={() => setOpen(false)} color="inherit">Cancel</Button>
          <Button variant="contained" onClick={handleSubmit} disabled={!form.name}>
            {editing ? "Save Changes" : "Add Category"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Confirm Delete Dialog (Massive) */}
      <Dialog open={confirm.open} TransitionComponent={Transition} keepMounted onClose={closeConfirm} maxWidth="xs" fullWidth
        PaperProps={{ sx: { borderRadius: 1.2 } }}>
        <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <WarningAmber color="warning" /> Confirm deletion
        </DialogTitle>
        <DialogContent dividers>
          <Typography>
            {confirm.items.length === 1
              ? <>Are you sure you want to delete <strong>{confirm.items[0].name}</strong>?</>
              : <>Are you sure you want to delete these <strong>{confirm.items.length} categories</strong>?</>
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