import type { MetadataRoute } from "next";

// Faz o site virar "app": dá para instalar no celular, tablet e computador.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OS digital GC — Gabriel Campos",
    short_name: "GC Lab",
    description: "Ordens de serviço, quadro de etapas e financeiro do laboratório Gabriel Campos.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#000000",
    theme_color: "#000000",
    lang: "pt-BR",
    // Atalhos ao segurar o ícone do app (Android e computador).
    shortcuts: [
      { name: "Foto do estoque", short_name: "Foto estoque", url: "/dashboard/estoque?foto=1", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Lançar OS", short_name: "Lançar OS", url: "/dashboard/lancar", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Quadro de etapas", short_name: "Quadro", url: "/dashboard/quadro", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Ordens de serviço", short_name: "Ordens", url: "/dashboard/ordens", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
