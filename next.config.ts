import type {NextConfig} from "next";

export const DEFAULT_FILE_URL = new URL("http://localhost:45000/payload")
const file_redirect_destination = process.env.FILE_BASE_URL || DEFAULT_FILE_URL.toString();

const nextConfig: NextConfig = {
    output: "standalone",
    async redirects() {
        return [
            {
                source: '/files/:slug+',
                destination: `${file_redirect_destination}/:slug+`, // Matched parameters can be used in the destination
                permanent: false,
                basePath: false, // Don't prefix with apps' base path
            },
        ]
    },
};

export default nextConfig;
