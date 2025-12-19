// StatsPage.jsx
import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Chip,
  Button,
  Divider,
  Stack,
  Snackbar,
  Alert,
  CircularProgress
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
  EmojiEvents,
  Assessment,
  AutoGraph,
  Assignment,
  SmartToy as RobotIcon,
  Category as CategoryIcon,
  People as PeopleIcon,
  EventBusy,
  EventAvailable,
  Lightbulb as LightbulbIcon,
  CheckCircleOutline as CheckIcon,
  CalendarToday as CalendarIcon
} from "@mui/icons-material";
import { api } from "../api";

export default function StatsPage() {
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [categories, setCategories] = useState([]);

  // === Top 10 Users by Story Points ===
  const [topUsersBySp, setTopUsersBySp] = useState([]);

  // === AI summary state ===
  const [summary, setSummary] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);

  // === Toast state ===
  const [toast, setToast] = useState({ open: false, severity: "success", message: "" });
  const showToast = (severity, message) => setToast({ open: true, severity, message });
  const closeToast = (_, reason) => {
    if (reason === "clickaway") return;
    setToast((t) => ({ ...t, open: false }));
  };

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const [tRes, uRes, cRes, spRes] = await Promise.all([
        api.get("/tasks"),
        api.get("/users"),
        api.get("/categories"),
        api.get("/stats/storypoints-by-user")
      ]);

      setTasks(tRes.data.data);
      setUsers(uRes.data.data || []);
      setCategories(cRes.data.data || []);

      const top10 = (spRes?.data?.data || [])
        .slice()
        .sort((a, b) => Number(b.total_points || 0) - Number(a.total_points || 0))
        .slice(0, 10);
      setTopUsersBySp(top10);
    } catch (error) {
      console.error("Error loading stats data", error);
    }
  }

  // === AI Generation Logic ===
  const handleGenerateSummary = async () => {
    setLoadingAi(true);
    setSummary(null);
    try {
      const res = await api.get("/ai/daily-summary");
      const data = res.data?.data || {};

      setSummary({
        date: data.date,
        count: data.count || 0,
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        tasks: Array.isArray(data.tasks) ? data.tasks : []
      });

      showToast("success", "Daily summary generated successfully");
    } catch (e) {
      console.error(e?.response?.data || e);
      setSummary({ suggestions: ["Could not retrieve AI analysis."], tasks: [] });
      showToast("error", e?.response?.data?.message || "Error generating summary");
    } finally {
      setLoadingAi(false);
    }
  };

  // Memoized lookups for names
  const userNameById = useMemo(() => {
    const map = new Map();
    users.forEach((u) => map.set(String(u.id), `${u.name} ${u.lastname}`.trim()));
    return map;
  }, [users]);

  const categoryNameById = useMemo(() => {
    const map = new Map();
    categories.forEach((c) => map.set(String(c.id), c.name));
    return map;
  }, [categories]);

  // === Metrics Calculation (Corrected Date Logic) ===
  const metrics = useMemo(() => {
    const empty = {
      completion: 0,
      byStage: {},
      byCategory: {},
      overdue: 0,
      dueNext7: 0
    };
    if (!tasks.length) return empty;

    // Completion Rate
    const doneCount = tasks.filter((t) => t.stage === "Done").length;
    const completion = Math.round((doneCount / tasks.length) * 100);

    // Aggregations
    const aggregate = (key) =>
      tasks.reduce((acc, t) => {
        const k = t[key] || "N/A";
        acc[k] = (acc[k] || 0) + 1;
        return acc;
      }, {});

    const byStage = aggregate("stage");
    const byCategory = aggregate("category_id");

    // Date helpers (timezone/day safe)
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const getLocalDate = (isoDateStr) => {
      if (!isoDateStr) return null;
      const d = new Date(isoDateStr);
      // normalize to local day using UTC date parts (prevents off-by-one)
      return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    };

    const overdue = tasks.filter((t) => {
      if (!t.deadline || t.stage === "Done") return false;
      const d = getLocalDate(t.deadline);
      return d < todayStart;
    }).length;

    // Next 7 days INCLUDING today (today..today+6)
    const end7 = new Date(todayStart);
    end7.setDate(end7.getDate() + 6);

    const dueNext7 = tasks.filter((t) => {
      if (!t.deadline || t.stage === "Done") return false;
      const d = getLocalDate(t.deadline);
      return d && d >= todayStart && d <= end7;
    }).length;

    return { completion, byStage, byCategory, overdue, dueNext7 };
  }, [tasks]);

  // Categories list
  const categoriesWithTasks = useMemo(() => {
    return Object.entries(metrics.byCategory)
      .filter(([id, count]) => id !== "N/A" && count > 0)
      .map(([id, count]) => ({
        name: categoryNameById.get(String(id)) || `Category ${id}`,
        count
      }))
      .sort((a, b) => b.count - a.count);
  }, [metrics.byCategory, categoryNameById]);

  // Stage rows with percent
  const stagesForView = useMemo(() => {
    const total = tasks.length || 0;
    const order = ["Backlog", "In Progress", "Review", "Done"];
    return order.map((stage) => {
      const count = Number(metrics.byStage?.[stage] || 0);
      const pct = total ? Math.round((count / total) * 100) : 0;
      return { stage, count, pct };
    });
  }, [metrics.byStage, tasks.length]);

  const getProgressColor = (value) => {
    if (value < 25) return "error";
    if (value < 75) return "warning";
    return "success";
  };

  // Quick totals
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.stage === "Done").length;

  // Small inline KPI row (icon + title + number inline)
  const InlineKpi = ({ icon, title, value }) => (
    <Card sx={{ borderRadius: 1.5, height: "100%", border: "1px solid", borderColor: "divider" }}>
      <CardContent sx={{ py: 2 }}>
        <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
          <Stack direction="row" spacing={1} alignItems="center">
            {icon}
            <Typography variant="body2" color="text.secondary" fontWeight={800}>
              {title}
            </Typography>
          </Stack>

          <Typography variant="h5" fontWeight={900}>
            {value}
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );

  return (
    <Box sx={{ p: { xs: 0, md: 0 } }}>
      {/* Page Header */}
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={2}
        sx={{ px: { xs: 1, md: 0 } }}
      >
        <Typography variant="h5" fontWeight={800}>
          Stats
        </Typography>
      </Box>

      {/* AI Insights Action Card */}
      <Card
        sx={{
          mb: 2,
          borderRadius: 2,
          p: 2,
          border: "1px solid",
          borderColor: "divider",
          boxShadow: 1,
          mx: { xs: 1, md: 0 }
        }}
      >
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Typography variant="h6" fontWeight={800} display="flex" alignItems="center" gap={1}>
            <RobotIcon color="primary" /> AI Insights
          </Typography>

          <Button
            variant="contained"
            onClick={handleGenerateSummary}
            disabled={loadingAi}
            startIcon={loadingAi ? <CircularProgress size={20} color="inherit" /> : <RobotIcon />}
            sx={{ textTransform: "none", fontWeight: 700, px: 3 }}
          >
            {loadingAi ? "Analyzing..." : "Generate"}
          </Button>
        </Box>
      </Card>

      {/* AI Summary Card (Styled) */}
      {(loadingAi || summary) && (
        <Card
          sx={{
            mb: 3,
            borderRadius: 2,
            border: "1px solid",
            borderColor: "divider",
            mx: { xs: 1, md: 0 },
            background: (theme) =>
              `linear-gradient(180deg, ${alpha(theme.palette.background.paper, 1)} 0%, ${alpha(
                theme.palette.primary.main,
                0.04
              )} 100%)`,
            boxShadow: 3
          }}
        >
          <CardContent sx={{ p: 3 }}>
            {/* Summary Header */}
            <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
              <Box display="flex" alignItems="center" gap={1.5}>
                <Box
                  sx={{
                    bgcolor: "primary.soft",
                    p: 1,
                    borderRadius: "50%",
                    display: "flex",
                    color: "primary.main"
                  }}
                >
                  <RobotIcon fontSize="medium" />
                </Box>

                <Box>
                  <Typography variant="h6" fontWeight={800} lineHeight={1.2}>
                    Executive Daily Brief
                  </Typography>

                  {summary?.date && (
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      display="flex"
                      alignItems="center"
                      gap={0.5}
                    >
                      <CalendarIcon fontSize="inherit" /> {summary.date}
                    </Typography>
                  )}
                </Box>
              </Box>

              {summary && (
                <Chip
                  label={`${summary.count} Priority Tasks`}
                  color="error"
                  size="small"
                  sx={{ fontWeight: "bold" }}
                />
              )}
            </Box>

            <Divider sx={{ mb: 2 }} />

            {/* Loading State inside card */}
            {loadingAi && (
              <Stack alignItems="center" justifyContent="center" spacing={2} sx={{ py: 4 }}>
                <CircularProgress size={30} thickness={4} />
                <Typography variant="body2" color="text.secondary">
                  Consulting AI Strategy...
                </Typography>
              </Stack>
            )}

            {/* Results Grid */}
            {!loadingAi && summary && (
              <Grid container spacing={3}>
                {/* Left Col: Suggestions */}
                <Grid item xs={12} md={7}>
                  <Typography
                    variant="subtitle2"
                    color="primary"
                    fontWeight={700}
                    mb={1}
                    display="flex"
                    alignItems="center"
                    gap={1}
                  >
                    <LightbulbIcon fontSize="small" /> STRATEGIC ACTIONS
                  </Typography>

                  <Box
                    sx={{
                      bgcolor: (theme) => alpha(theme.palette.primary.main, 0.05),
                      borderRadius: 2,
                      p: 2
                    }}
                  >
                    <List disablePadding>
                      {summary.suggestions?.length > 0 ? (
                        summary.suggestions.map((sug, idx) => (
                          <ListItem key={idx} alignItems="flex-start" sx={{ px: 0, py: 0.5 }}>
                            <Box mr={1.5} mt={0.5} color="success.main">
                              <CheckIcon fontSize="small" />
                            </Box>
                            <ListItemText
                              primary={sug}
                              primaryTypographyProps={{
                                variant: "body2",
                                fontWeight: 500,
                                color: "text.primary"
                              }}
                            />
                          </ListItem>
                        ))
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          No immediate suggestions.
                        </Typography>
                      )}
                    </List>
                  </Box>
                </Grid>

                {/* Right Col: Specific Tasks */}
                <Grid item xs={12} md={5}>
                  <Typography variant="subtitle2" color="text.secondary" fontWeight={700} mb={1}>
                    FOCUS TASKS
                  </Typography>

                  <Stack spacing={1}>
                    {summary.tasks?.length > 0 ? (
                      summary.tasks.map((t) => (
                        <Card key={t.id} variant="outlined" sx={{ borderRadius: 1.5, borderColor: "divider" }}>
                          <CardContent sx={{ p: "12px !important", "&:last-child": { pb: "12px !important" } }}>
                            <Typography variant="subtitle2" fontWeight={700} noWrap title={t.title}>
                              {t.title}
                            </Typography>

                            <Stack direction="row" justifyContent="flex-end" alignItems="center" mt={0.75}>
                              {t.assignee ? (
                                <Chip label={t.assignee} size="small" sx={{ height: 20, fontSize: "0.7rem" }} />
                              ) : (
                                <Typography variant="caption" color="error">
                                  Unassigned
                                </Typography>
                              )}
                            </Stack>
                          </CardContent>
                        </Card>
                      ))
                    ) : (
                      <Typography variant="body2" color="text.secondary" fontStyle="italic">
                        No critical tasks pending for today.
                      </Typography>
                    )}
                  </Stack>
                </Grid>
              </Grid>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Stats Grid */}
      <Grid container spacing={2} sx={{ px: { xs: 1, md: 0 } }}>
        {/* Total / Completed / Overdue / Due Next 7 Days */}
        <Grid item xs={12} sm={6} md={3}>
          <InlineKpi icon={<Assignment color="primary" />} title="Total Tasks" value={totalTasks} />
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <InlineKpi icon={<EventAvailable color="success" />} title="Completed" value={completedTasks} />
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <InlineKpi icon={<EventBusy color="error" />} title="Overdue" value={metrics.overdue} />
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <InlineKpi icon={<CalendarIcon color="warning" />} title="Due Next 7 Days" value={metrics.dueNext7} />
        </Grid>

        {/* Completion Rate (kept) */}
        <Grid item xs={12} md={6}>
          <Card sx={{ borderRadius: 1.5, height: "100%", border: "1px solid", borderColor: "divider" }}>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1.25}>
                <Typography variant="h6" fontWeight={800}>
                  Completion Rate
                </Typography>
                <Assessment color="primary" />
              </Box>

              <Typography variant="h3" fontWeight={800} color="primary.main">
                {metrics.completion}%
              </Typography>

              <LinearProgress
                variant="determinate"
                value={metrics.completion}
                color={getProgressColor(metrics.completion)}
                sx={{ height: 10, borderRadius: 5, mt: 2 }}
              />

              <Typography variant="caption" color="text.secondary" display="block" mt={1}>
                {tasks.filter((t) => t.stage === "Done").length} of {tasks.length} tasks completed.
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Tasks by Stage (percent + (count)) */}
        <Grid item xs={12} md={6}>
          <Card sx={{ borderRadius: 1.5, height: "100%", border: "1px solid", borderColor: "divider" }}>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1.25}>
                <Typography variant="h6" fontWeight={800}>
                  Tasks by Stage
                </Typography>
                <AutoGraph color="secondary" />
              </Box>

              <Divider sx={{ mb: 1.5 }} />

              {stagesForView.map((s) => (
                <Box key={s.stage} sx={{ mb: 1.25 }}>
                  <Box display="flex" alignItems="center" justifyContent="space-between" mb={0.5}>
                    <Typography variant="body2" fontWeight={800}>
                      {s.stage}
                    </Typography>

                    <Typography variant="body2" fontWeight={900}>
                      {s.pct}%{" "}
                      <Typography component="span" variant="body2" color="text.secondary" fontWeight={700}>
                        ({s.count})
                      </Typography>
                    </Typography>
                  </Box>

                  <LinearProgress variant="determinate" value={s.pct} sx={{ height: 8, borderRadius: 5 }} />
                </Box>
              ))}
            </CardContent>
          </Card>
        </Grid>

        {/* Tasks by Category */}
        <Grid item xs={12} md={6}>
          <Card sx={{ borderRadius: 1.5, border: "1px solid", borderColor: "divider" }}>
            <CardContent>
              <Box display="flex" alignItems="center" gap={1} mb={1.25}>
                <CategoryIcon color="primary" />
                <Typography variant="h6" fontWeight={800}>
                  Tasks by Category
                </Typography>
              </Box>

              <Divider sx={{ mb: 1.25 }} />

              <List disablePadding>
                {categoriesWithTasks.length ? (
                  categoriesWithTasks.map(({ name, count }) => (
                    <ListItem key={name} disablePadding sx={{ py: 0.5 }}>
                      <ListItemText primary={name} />
                      <Chip label={count} size="small" />
                    </ListItem>
                  ))
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No categories with tasks.
                  </Typography>
                )}
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* Top 10 Users by Story Points */}
        <Grid item xs={12} md={6}>
          <Card sx={{ borderRadius: 1.5, border: "1px solid", borderColor: "divider" }}>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between" mb={1.25}>
                <Box display="flex" alignItems="center" gap={1}>
                  <PeopleIcon color="primary" />
                  <Typography variant="h6" fontWeight={800}>
                    Top 10 Users (Story Points)
                  </Typography>
                </Box>

                <Chip
                  label="Leaderboard"
                  size="small"
                  sx={{ fontWeight: 900, bgcolor: (t) => alpha(t.palette.primary.main, 0.08) }}
                />
              </Box>

              <Divider sx={{ mb: 1.25 }} />

              {topUsersBySp.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No story points data available.
                </Typography>
              ) : (
                <List disablePadding>
                  {topUsersBySp.map((u, index) => {
                    const isFirst = index === 0;

                    return (
                      <ListItem
                        key={u.user_id}
                        disablePadding
                        sx={{
                          py: 0.75,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between"
                        }}
                      >
                        <Stack direction="row" spacing={1.25} alignItems="center">
                          <Chip
                            icon={isFirst ? <EmojiEvents sx={{ fontSize: 18 }} /> : null}
                            label={isFirst ? "" : `#${index + 1}`}
                            size="small"
                            color={isFirst ? "warning" : "default"}
                            sx={{
                              fontWeight: 900,
                              minWidth: 46,
                              "& .MuiChip-icon": {
                                marginRight: "-10px",
                                color: "#ffffffff"
                              }
                            }}
                          />
                          <Typography variant="body2" fontWeight={800}>
                            {u.name} {u.lastname}
                          </Typography>
                        </Stack>

                        {/* Violet shaded points chip (matches primary buttons) */}
                        <Chip
                          label={`${Number(u.total_points || 0)} pts`}
                          size="small"
                          variant="outlined"
                          sx={{
                            fontWeight: 900,
                            bgcolor: (t) => alpha(t.palette.primary.main, 0.12),
                            color: "primary.main",
                            borderColor: (t) => alpha(t.palette.primary.main, 0.35)
                          }}
                        />
                      </ListItem>
                    );
                  })}
                </List>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Toast Notification */}
      <Snackbar
        open={toast.open}
        autoHideDuration={3000}
        onClose={closeToast}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={closeToast}
          severity={toast.severity}
          variant="filled"
          elevation={6}
          sx={{ minWidth: 260, borderRadius: 2 }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
