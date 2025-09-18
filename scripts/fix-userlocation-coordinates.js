import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
dotenv.config();

async function fixCoordinates() {
  const client = new MongoClient(process.env.DATABASE_URL);
  try {
    await client.connect();
    const db = client.db();
    const collection = db.collection('UserLocation');

    const cursor = collection.find({
      'location.coordinates': { $type: 'array' }
    });

    let updatedCount = 0;
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      const coords = doc.location?.coordinates;
      if (coords && (typeof coords[0] === 'string' || typeof coords[1] === 'string')) {
        const newCoords = [
          parseFloat(coords[0]),
          parseFloat(coords[1])
        ];
        await collection.updateOne(
          { _id: doc._id },
          { $set: { 'location.coordinates': newCoords } }
        );
        updatedCount++;
        console.log(`Updated _id: ${doc._id} to coordinates:`, newCoords);
      }
    }
    console.log(`\nTotal documents updated: ${updatedCount}`);
  } catch (err) {
    console.error('Error updating coordinates:', err);
  } finally {
    await client.close();
  }
}

fixCoordinates(); 