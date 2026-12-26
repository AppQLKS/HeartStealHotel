CREATE TABLE "hotel_knowledge_base" (
 "id" SERIAL PRIMARY KEY,
 "category" TEXT NOT NULL,
 "title" TEXT NOT NULL,
 "content" TEXT NOT NULL,
 "published" BOOLEAN NOT NULL DEFAULT FALSE,
 "updated_at" TIMESTAMP(3) NOT NULL
);
