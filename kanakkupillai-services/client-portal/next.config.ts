import type { NextConfig } from "next";

// Prototype has no backend yet — the Services page runs entirely on
// hardcoded sample data (see src/lib/data/services.ts), so there is no API
// proxy to configure here. Add one (mirroring ProjectGovernance's
// next.config.ts) once a real services API exists.
const nextConfig: NextConfig = {};

export default nextConfig;
