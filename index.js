const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const app = express()
const port = 9000
require('dotenv').config()

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.send('Hello World!')
})

const uri = process.env.MONGO_DB_URI;

const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        await client.connect();
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");

        const database = client.db(process.env.AUTH_DB_NAME);
        const destinationsCollection = database.collection('destinations');

        app.get("/api/destinations", async (req, res) => {
            try {
                const { search, category, region, sort, page } = req.query;


                let query = {};

                if (search) {
                    query.title = { $regex: search, $options: "i" };
                }
                if (category) {
                    query.category = category;
                }
                if (region) {
                    query.region = region;
                }


                let sortOption = { createdAt: -1 };
                if (sort === "rating-high") {
                    sortOption = { rating: -1 };
                } else if (sort === "rating-low") {
                    sortOption = { rating: 1 };
                } else if (sort === "oldest") {
                    sortOption = { createdAt: 1 };
                }

                const itemsPerPage = 12;
                const currentPage = parseInt(page) || 1;
                const skip = (currentPage - 1) * itemsPerPage;
                const totalItems = await destinationsCollection.countDocuments(query);
                const totalPages = Math.ceil(totalItems / itemsPerPage);

                const result = await destinationsCollection
                    .find(query)
                    .project({
                        title: 1,
                        image: 1,
                        category: 1,
                        region: 1,
                        location: 1,
                        rating: 1,
                        shortDescription: 1,
                        user: 1,
                        createdAt: 1
                    })
                    .sort(sortOption)
                    .skip(skip)
                    .limit(itemsPerPage)
                    .toArray();

                res.status(200).send({
                    success: true,
                    totalItems,
                    totalPages,
                    currentPage,
                    data: result || [],
                });
            } catch (err) {
                console.error("Error fetching destinations:", err);
                res.status(500).send({
                    success: false,
                    message: err.message || "Failed to fetch destinations",
                });
            }
        });




        app.get("/api/destinations/:id", async (req, res) => {
            try {
                const { id } = req.params;

                if (!ObjectId.isValid(id)) {
                    return res.status(400).send({
                        success: false,
                        message: "Invalid ID format",
                    });
                }

                const query = { _id: new ObjectId(id) };
                const destination = await destinationsCollection.findOne(query);

                if (!destination) {
                    return res.status(404).send({
                        success: false,
                        message: "Destination not found",
                    });
                }

                const relatedQuery = {
                    category: destination.category,
                    _id: { $ne: destination._id }
                };

                const relatedItems = await destinationsCollection
                    .find(relatedQuery)
                    .project({ title: 1, location: 1, image: 1, rating: 1 })
                    .limit(2)
                    .toArray();

                res.status(200).send({
                    success: true,
                    data: destination,
                    relatedItems: relatedItems,
                });
            } catch (err) {
                console.error("Error fetching destination details:", err);
                res.status(500).send({
                    success: false,
                    message: err.message || "Failed to fetch destination details",
                });
            }
        });


        app.get("/api/manage-destinations", async (req, res) => {
            // console.log(req.query)
            try {
                const { email, role } = req.query;

                if (!email || !role) {
                    return res.status(400).json({ message: "Missing query parameters" });
                }

                let query = {};

                if (role !== "admin") {
                    query = { "user.email": email };
                }


                const result = await destinationsCollection
                    .find(query)
                    .sort({ _id: -1 })
                    .toArray();

                res.status(200).json(result);
            } catch (error) {
                res.status(500).json({ message: error.message });
            }
        });


        app.delete("/api/delete-destinations/:id", async (req, res) => {
            try {
                const { id } = req.params;
                const query = { _id: new ObjectId(id) };

                const result = await destinationsCollection.deleteOne(query);

                if (result.deletedCount === 0) {
                    return res.status(404).send({ success: false, message: "Item not found" });
                }

                res.status(200).send({ success: true, message: "Successfully deleted" });
            } catch (err) {
                res.status(500).send({ success: false, message: "Failed to delete" });
            }
        });

        app.post("/api/destinations", async (req, res) => {
            try {
                const destinationData = req.body;
                const rating = Number(destinationData.rating);

                const newDestination = {
                    title: destinationData.title,
                    location: destinationData.location,
                    shortDescription: destinationData.shortDescription,
                    longDescription: destinationData.longDescription,
                    rating: !isNaN(rating) ? Math.min(Math.max(rating, 1), 5) : 5.0,
                    category: destinationData.category,
                    region: destinationData.region,
                    image: destinationData.image,
                    status: destinationData.status || "pending",
                    user: {
                        name: destinationData.user?.name,
                        email: destinationData.user?.email,
                        id: destinationData.user?.id,
                        role: destinationData.user?.role
                    },
                    createdAt: new Date(),
                    updatedAt: new Date()
                };

                const result = await destinationsCollection.insertOne(newDestination);

                res.status(201).send({
                    success: true,
                    insertedId: result.insertedId,
                    message: "Destination added successfully!"
                });

            } catch (err) {
                console.error("Error adding destination:", err);
                res.status(500).send({
                    success: false,
                    message: err.message || "Failed to add destination"
                });
            }
        });

    } catch (error) {
        console.error("MongoDB Connection Error:", error);
    }
}

run().catch(console.dir);

app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})