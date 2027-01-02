import { buildOsmPlaceIndex, writePlaceSnapshot } from "../src/lib/place-refresh";
import { savePlaceIndex } from "../src/lib/place-index";

const snapshot = await buildOsmPlaceIndex();
await writePlaceSnapshot(snapshot);
try {
  await savePlaceIndex(snapshot);
  console.log("saved database index");
} catch (error) {
  console.log("database index skipped:", error instanceof Error ? error.message : error);
}
console.log(JSON.stringify({
  restaurants: snapshot.restaurants,
  hotels: snapshot.hotels,
  osmRestaurants: snapshot.osmRestaurants,
  osmHotels: snapshot.osmHotels,
  fsqRestaurants: snapshot.fsqRestaurants,
  fsqHotels: snapshot.fsqHotels,
  total: snapshot.places.length,
  refreshedAt: snapshot.refreshedAt,
}));
