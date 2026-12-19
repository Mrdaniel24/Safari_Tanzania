CREATE TABLE public_listings (
 property_id TEXT PRIMARY KEY REFERENCES properties(id),
 published INTEGER NOT NULL CHECK(published IN (0,1)),
 district TEXT NOT NULL DEFAULT '',
 neighbourhood TEXT NOT NULL DEFAULT '',
 landmark TEXT NOT NULL DEFAULT '',
 latitude REAL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL CHECK(longitude BETWEEN -180 AND 180)
);
