import React, { useEffect, useState } from "react";
import { Box, Typography, CircularProgress, LinearProgress } from "@mui/material";
import { alpha } from "@mui/material/styles";
import logo from "../assets/logo_taskorbit.png";

export default function LoadingPage() {
    const [progress, setProgress] = useState(0);

    // Smooth fake progress
    useEffect(() => {
        const timer = setInterval(() => {
            setProgress((p) => (p >= 95 ? p : p + 1.5));
        }, 120);
        return () => clearInterval(timer);
    }, []);

    return (
        <Box
            sx={{
                minHeight: "100vh",
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: `linear-gradient(
          180deg,
          ${alpha("#0b0f1a", 0.98)} 0%,
          ${alpha("#0b0f1a", 1)} 100%
        )`,
            }}
        >
            <Box
                sx={{
                    width: "100%",
                    maxWidth: 360,
                    px: 3,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    textAlign: "center",
                }}
            >
                <Box
                    component="img"
                    src={logo}
                    alt="TaskOrbit"
                    sx={{
                        width: { xs: 200, sm: 240 },
                        mb: 3,
                        userSelect: "none",
                        pointerEvents: "none",
                    }}
                />

                <Typography
                    variant="h6"
                    sx={{ fontWeight: 700, color: "white", mb: 1 }}
                >
                    Loading TaskOrbit
                </Typography>

                <Typography
                    variant="body2"
                    sx={{ color: alpha("#ffffff", 0.7), mb: 3 }}
                >
                    Preparing your workspace…
                </Typography>

                <CircularProgress size={28} sx={{ color: "#eaac1f", mb: 2 }} />

                <LinearProgress
                    variant="determinate"
                    value={progress}
                    sx={{
                        width: "100%",
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: alpha("#ffffff", 0.1),
                        "& .MuiLinearProgress-bar": {
                            backgroundColor: "#eaac1f",
                        },
                    }}
                />

                <Typography
                    variant="caption"
                    sx={{ mt: 1, color: alpha("#ffffff", 0.6) }}
                >
                    {Math.round(progress)}%
                </Typography>
            </Box>
        </Box>
    );
}
