import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/firebase-config[.]json")({
  server: {
    handlers: {
      GET: async () => {
        const apiKey = process.env.GOOGLE_API_KEY;
        if (!apiKey) {
          return new Response("Config manquante", { status: 500 });
        }
        return Response.json(
          {
            apiKey,
            authDomain: "gaglain-635e6.firebaseapp.com",
            projectId: "gaglain-635e6",
            storageBucket: "gaglain-635e6.firebasestorage.app",
            messagingSenderId: "734017129002",
            appId: "1:734017129002:web:cf011f8bd238da59c75153",
            measurementId: "G-WH7QCGYT07",
          },
          {
            headers: {
              "cache-control": "public, max-age=300",
            },
          },
        );
      },
    },
  },
});