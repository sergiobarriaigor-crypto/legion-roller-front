import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Permite acceder al servidor de desarrollo (y su WebSocket de HMR) desde
  // la IP LAN del PC -- sin esto, Next.js bloquea por seguridad las
  // conexiones de HMR que no vengan de localhost, lo que en /debug-video-v2
  // dispara un loop de recarga continua que hace inutilizable la página
  // desde el celular. Solo afecta al servidor de desarrollo (`next dev`);
  // no existe ningún equivalente en builds de producción.
  allowedDevOrigins: ["192.168.1.111"],
};

export default nextConfig;
