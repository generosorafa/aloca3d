import type { Metadata } from "next";
import AlocaApp from "./AlocaApp";

export const metadata: Metadata = {
  title: {
    absolute: "Aloca3D — Cada real no lugar certo",
  },
  description:
    "Organize entradas, reservas e retiradas da sua produção 3D em caixas claros.",
};

export default function Home() {
  return <AlocaApp />;
}
