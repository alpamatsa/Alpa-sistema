import type { NextConfig } from "next";

const config: NextConfig = { poweredByHeader: false, serverExternalPackages: ["@react-pdf/renderer", "exceljs"],
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } } };
export default config;
