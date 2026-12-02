import "server-only";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { config } from "./config";

/** Abstracción del almacenamiento de ficheros: el resto de la app no depende del SDK de S3. */
export interface FileStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ stream: ReadableStream; contentLength?: number } | null>;
  remove(key: string): Promise<void>;
}

const globalForS3 = globalThis as typeof globalThis & { _s3Client?: S3Client; _bucketReady?: Promise<void> };

function getClient(): S3Client {
  if (!globalForS3._s3Client) {
    const { endpoint, region, accessKeyId, secretAccessKey } = config.s3;
    globalForS3._s3Client = new S3Client({
      endpoint,
      region,
      credentials: { accessKeyId, secretAccessKey },
      // RustFS/MinIO sirven los buckets por ruta (http://host/bucket/clave), no por subdominio.
      forcePathStyle: true,
    });
  }
  return globalForS3._s3Client;
}

function isNotFound(error: unknown): boolean {
  if (!(error instanceof S3ServiceException)) return false;
  return error.$metadata.httpStatusCode === 404 || ["NotFound", "NoSuchBucket", "NoSuchKey"].includes(error.name);
}

/** Crea el bucket si no existe. Se ejecuta una sola vez por proceso. */
function ensureBucket(): Promise<void> {
  if (!globalForS3._bucketReady) {
    const Bucket = config.s3.bucket;
    const client = getClient();
    globalForS3._bucketReady = client
      .send(new HeadBucketCommand({ Bucket }))
      .then(() => undefined)
      .catch(async (error: unknown) => {
        if (!isNotFound(error)) throw error;
        await client.send(new CreateBucketCommand({ Bucket }));
      })
      .catch((error: unknown) => {
        globalForS3._bucketReady = undefined;
        throw error;
      });
  }
  return globalForS3._bucketReady;
}

export const s3Storage: FileStorage = {
  async put(key, body, contentType) {
    await ensureBucket();
    await getClient().send(
      new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  },

  async get(key) {
    await ensureBucket();
    try {
      const res = await getClient().send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }));
      if (!res.Body) return null;
      return { stream: res.Body.transformToWebStream(), contentLength: res.ContentLength };
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  async remove(key) {
    await ensureBucket();
    await getClient().send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }));
  },
};
