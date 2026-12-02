import "server-only";
import { MongoClient, type Db } from "mongodb";
import { config } from "./config";

/**
 * Conexión singleton a MongoDB.
 * Se guarda la promesa en `globalThis` porque en desarrollo el hot-reload vuelve a evaluar los módulos
 * y, sin esto, cada recarga abriría un pool de conexiones nuevo.
 */
const globalForMongo = globalThis as typeof globalThis & { _mongoClientPromise?: Promise<MongoClient> };

function getClient(): Promise<MongoClient> {
  if (!globalForMongo._mongoClientPromise) {
    globalForMongo._mongoClientPromise = new MongoClient(config.mongoUri).connect().catch((error: unknown) => {
      // Si la conexión falla, se olvida la promesa para reintentar en la siguiente petición.
      globalForMongo._mongoClientPromise = undefined;
      throw error;
    });
  }
  return globalForMongo._mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(config.mongoDb);
}
