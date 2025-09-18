import { MongoClient } from "mongodb";

let client;
let db;
async function createGeoIndex() {
  const db = await connectToMongo();
  await db.collection('UserLocation').createIndex({ location: '2dsphere' });
  console.log("✅ 2dsphere index created on UserLocation.location");
}

export async function connectToMongo() {
  if (db) return db;

  client = new MongoClient(process.env.DATABASE_URL);
  await client.connect();
  db = client.db();
createGeoIndex().catch(console.error);

  return db;
}
