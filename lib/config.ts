import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}. Revisa .env.local (hay un ejemplo en .env.example).`);
  return value;
}

/** Configuración del servidor leída de las variables de entorno. Se evalúa al usarse, no al importarse, para no romper el build. */
export const config = {
  get mongoUri() {
    return required("MONGODB_URI");
  },
  get mongoDb() {
    return process.env.MONGODB_DB || "ia-documents";
  },
  get s3() {
    return {
      endpoint: required("S3_ENDPOINT"),
      accessKeyId: required("S3_ACCESS_KEY_ID"),
      secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
      region: process.env.S3_REGION || "us-east-1",
      bucket: process.env.S3_BUCKET || "ia-documents",
    };
  },
};
