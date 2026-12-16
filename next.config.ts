import type { NextConfig } from "next";

const config: NextConfig = { poweredByHeader: false, serverExternalPackages: ["@react-pdf/renderer", "exceljs"] };
export default config;
