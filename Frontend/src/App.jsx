
import React, { useState } from "react";
import { AppLayout } from "./components/Layout.jsx";
import KanbanPage from "./pages/KanbanPage.jsx";
import TasksPage from "./pages/TasksPage.jsx";
import UsersPage from "./pages/UsersPage.jsx";
import CategoriesPage from "./pages/CategoriesPage.jsx";
import StatsPage from "./pages/StatsPage.jsx";

export default function App() {
  const [page, setPage] = useState("kanban");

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

  return (
    <AppLayout activePage={page} onChangePage={setPage}>
      {renderPage()}
    </AppLayout>
  );
}
