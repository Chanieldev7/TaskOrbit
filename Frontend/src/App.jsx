import React, { useEffect, useState } from "react";
import { AppLayout } from "./components/Layout.jsx";
import KanbanPage from "./pages/KanbanPage.jsx";
import TasksPage from "./pages/TasksPage.jsx";
import UsersPage from "./pages/UsersPage.jsx";
import CategoriesPage from "./pages/CategoriesPage.jsx";
import StatsPage from "./pages/StatsPage.jsx";
import LoadingPage from "./pages/LoadingPage.jsx";
import { fetchTasks, fetchUsers, fetchCategories } from "./api";

export default function App() {
  const [page, setPage] = useState("kanban");
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let alive = true;

    async function boot() {
      try {
        await Promise.all([
          fetchTasks(),
          fetchUsers(),
          fetchCategories(),
        ]);
      } catch (err) {
        console.error(err);
      } finally {
        if (alive) setBooting(false);
      }
    }

    boot();
    return () => {
      alive = false;
    };
  }, []);

  const renderPage = () => {
    switch (page) {
      case "tasks":
        return <TasksPage />;
      case "users":
        return <UsersPage />;
      case "categories":
        return <CategoriesPage />;
      case "stats":
        return <StatsPage />;
      case "kanban":
      default:
        return <KanbanPage />;
    }
  };

  if (booting) return <LoadingPage />;

  return (
    <AppLayout activePage={page} onChangePage={setPage}>
      {renderPage()}
    </AppLayout>
  );
}
