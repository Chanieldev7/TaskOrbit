import React from "react";
import {
  Box,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  useMediaQuery,
  IconButton,
  Toolbar,
  AppBar,
  Typography
} from "@mui/material";

import DashboardIcon from "@mui/icons-material/ViewKanban";
import ListAltIcon from "@mui/icons-material/Assignment";
import PeopleIcon from "@mui/icons-material/People";
import CategoryIcon from "@mui/icons-material/Category";
import BarChartIcon from "@mui/icons-material/BarChart";
import MenuIcon from "@mui/icons-material/Menu";

import logo from "../assets/logo_taskorbit.png";

const drawerWidth = 240;

const menuItems = [
  { id: "kanban", label: "Kanban Board", icon: <DashboardIcon />, color: "#6c4ddf" },
  { id: "tasks", label: "All Tasks", icon: <ListAltIcon />, color: "#1e88e5" },
  { id: "users", label: "Users", icon: <PeopleIcon />, color: "#009688" },
  { id: "categories", label: "Categories", icon: <CategoryIcon />, color: "#fb8c00" },
  { id: "stats", label: "Analytics", icon: <BarChartIcon />, color: "#8e24aa" }
];

export function AppLayout({ activePage, onChangePage, children }) {
  const isSmall = useMediaQuery("(max-width:900px)");
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const handleSelect = (id) => {
    onChangePage(id);
    setMobileOpen(false);
  };

  const drawer = (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#101418",
        color: "common.white",
        // CAMBIO 1: Reducimos padding vertical (de py:3 a pt:2, pb:1) para ganar espacio
        pt: 2,
        pb: 1,
        // CAMBIO 2: Evitamos que el contenedor principal tenga scroll
        overflow: "hidden"
      }}
    >
      {/* Logo TaskOrbit (clickeable) */}
      <Box
        onClick={() => handleSelect("kanban")}
        sx={{
          px: 2,
          mb: 3,
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-start",
          cursor: "pointer",
          // CAMBIO 3: Evita que el logo se encoja si falta espacio
          flexShrink: 0,
          "&:hover": { opacity: 0.9 }
        }}
      >
        <Box
          component="img"
          src={logo}
          alt="TaskOrbit Logo"
          sx={{
            width: 180,
            height: "auto",
            objectFit: "contain"
          }}
        />
      </Box>

      {/* Menú */}
      <List
        sx={{
          flexGrow: 1,
          px: 1,
          // CAMBIO 4: Scroll interno SOLO para el menú si la pantalla es muy pequeña.
          // Esto mantiene el footer siempre visible abajo.
          overflowY: "auto",
          "&::-webkit-scrollbar": { display: "none" }, // Opcional: Ocultar barra de scroll visualmente
          scrollbarWidth: "none" // Para Firefox
        }}
      >
        {menuItems.map((item) => {
          const isActive = activePage === item.id;

          return (
            <ListItemButton
              key={item.id}
              onClick={() => handleSelect(item.id)}
              sx={{
                position: "relative",
                borderRadius: 1.5,
                mb: 0.25,
                py: 1.25,
                "&::before": {
                  content: '""',
                  position: "absolute",
                  left: 0,
                  top: 6,
                  bottom: 6,
                  width: isActive ? 3 : 0,
                  borderRadius: 2,
                  bgcolor: isActive ? item.color : "transparent",
                  transition: "width 120ms ease, background-color 120ms ease"
                },
                "&:hover::before": {
                  width: 3,
                  bgcolor: item.color
                },
                bgcolor: "transparent",
                "&:hover": { bgcolor: "rgba(255,255,255,0.03)" }
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 40,
                  color: isActive ? item.color : "rgba(255,255,255,0.7)"
                }}
              >
                {item.icon}
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{
                  fontWeight: isActive ? 700 : 500,
                  fontSize: "0.95rem"
                }}
              />
            </ListItemButton>
          );
        })}
      </List>

      {/* Footer sidebar */}
      <Box
        sx={{
          px: 3,
          pb: 2,
          pt: 1, // Un poco de aire arriba del footer
          opacity: 0.7,
          // CAMBIO 5: Evita que el footer se aplaste o desaparezca
          flexShrink: 0
        }}
      >
        <Typography variant="caption" display="block">
          v1.0.0
        </Typography>
        <Typography variant="caption">
          © 2025 Chaniel J. López Soto
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "#f4f6f8" }}>
      {/* AppBar */}
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${drawerWidth}px)` },
          ml: { md: `${drawerWidth}px` },
          bgcolor: "rgba(255,255,255,0.9)",
          backdropFilter: "blur(8px)",
          color: "text.primary",
          borderBottom: "1px solid",
          borderColor: "divider"
        }}
      >
        <Toolbar sx={{ minHeight: { xs: 56, sm: 64 } }}>
          <IconButton
            color="inherit"
            edge="start"
            onClick={() => setMobileOpen(!mobileOpen)}
            sx={{ mr: 2, display: { md: "none" }, width: 44, height: 44 }}
            aria-label="Open navigation"
          >
            <MenuIcon />
          </IconButton>
          <Box sx={{ flexGrow: 1 }} />
        </Toolbar>
      </AppBar>

      {/* Sidebar */}
      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
        {isSmall ? (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={() => setMobileOpen(false)}
            ModalProps={{ keepMounted: true }}
            sx={{
              display: { xs: "block", md: "none" },
              "& .MuiDrawer-paper": {
                boxSizing: "border-box",
                width: drawerWidth,
                border: "none",
                bgcolor: "#101418" // Aseguramos fondo oscuro también en el paper
              }
            }}
          >
            {drawer}
          </Drawer>
        ) : (
          <Drawer
            variant="permanent"
            open
            sx={{
              display: { xs: "none", md: "block" },
              "& .MuiDrawer-paper": {
                boxSizing: "border-box",
                width: drawerWidth,
                border: "none",
                bgcolor: "#101418"
              }
            }}
          >
            {drawer}
          </Drawer>
        )}
      </Box>

      {/* Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, sm: 3 },
          width: { md: `calc(100% - ${drawerWidth}px)` },
          mt: { xs: 7, sm: 8 }
        }}
      >
        {children}

        {/* Footer mobile (Contenido principal) 
            Este footer aparece AL FINAL del contenido principal. 
            Si quieres eliminarlo porque ya está en el sidebar, puedes borrar este bloque.
        */}
        <Box
          component="footer"
          sx={{
            pt: 3,
            mt: 6,
            borderTop: "1px solid",
            borderColor: "divider",
            display: { xs: "flex", md: "none" },
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1
          }}
        >
          <Typography variant="caption">v1.0.0</Typography>
          <Typography variant="caption">
            © 2025 Chaniel J. López Soto
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}