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

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

const database = client.db(process.env.AUTH_DB_NAME);

const destinationsCollection = database.collection('destinations')

async function run() {
    try {

        app.get("/api/destinations", async (req, res) => {
            try {
                const result = await destinationsCollection
                    .find()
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
                    .sort({ createdAt: -1 })
                    .toArray();

                res.status(200).send({
                    success: true,
                    count: result ? result.length : 0,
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
                        id: destinationData.user?.id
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


        // Connect the client to the server	(optional starting in v4.7)
        await client.connect();
        // Send a ping to confirm a successful connection
        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {
        // Ensures that the client will close when you finish/error
        // await client.close();
    }
}
run().catch(console.dir);


app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})