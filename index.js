const express = require('express');
const cors = require('cors');

const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const GoogleGenAI = require("@google/genai").GoogleGenAI;
const app = express()
const port = 9000
require('dotenv').config()

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
    res.send('Hello World!')
})
const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});

const uri = process.env.MONGO_DB_URI;

const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

client.connect(() => {

  console.log('connecting to mongo db')

}).catch(console.dir)

        const database = client.db(process.env.AUTH_DB_NAME);
        const destinationsCollection = database.collection('destinations');
        const usersCollection = database.collection("user");
        const sessionCollection = database.collection('session');

        const verifyToken = async (req, res, next) => {
            const authHeader = req.headers?.authorization;
            if (!authHeader) {
                return res.status(401).send({ message: 'unauthorized access' });
            }

            const token = authHeader.split(' ')[1];
            if (!token) {
                return res.status(401).send({ message: 'unauthorized access' });
            }

            const query = { token: token };
            const session = await sessionCollection.findOne(query);

            if (!session) {
                return res.status(401).send({ message: 'unauthorized access' });
            }

            const userId = session.userId;
            const userQuery = { _id: typeof userId === 'string' ? new ObjectId(userId) : userId };

            const user = await usersCollection.findOne(userQuery);
            if (!user) {
                return res.status(401).send({ message: 'unauthorized access' });
            }

            req.user = user;
            next();
        };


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


        app.get("/api/manage-destinations", verifyToken , async (req, res) => {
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

        app.get("/api/destinations-latest", async (req, res) => {
            try {
                const result = await destinationsCollection
                    .find({})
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
                    .limit(6)
                    .toArray();

                res.status(200).send({
                    success: true,
                    message: "Latest 6 destinations fetched successfully",
                    data: result || []
                });
            } catch (err) {
                console.error("Error fetching latest destinations:", err);
                res.status(500).send({
                    success: false,
                    message: err.message || "Failed to fetch latest destinations",
                });
            }
        });

        app.get("/api/region-stats", async (req, res) => {
            try {
                const domesticCount = await destinationsCollection.countDocuments({
                    region: "domestic",
                    status: "pending"
                });

                const internationalCount = await destinationsCollection.countDocuments({
                    region: "international",
                    status: "pending"
                });

                res.status(200).send({
                    success: true,
                    message: "Region counts fetched successfully",
                    data: {
                        domestic: domesticCount,
                        international: internationalCount
                    }
                });
            } catch (err) {
                console.error("Error fetching region stats:", err);
                res.status(500).send({
                    success: false,
                    message: err.message || "Failed to fetch region stats",
                });
            }
        });

        app.get('/api/stats', async (req, res) => {
            try {
                const totalUsers = await usersCollection.countDocuments({});
                const totalDestinations = await destinationsCollection.countDocuments({});

                const oneYearAgo = new Date();
                oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

                const lastYearUsers = await usersCollection.countDocuments({
                    createdAt: { $gte: oneYearAgo }
                });

                const lastYearDestinations = await destinationsCollection.countDocuments({
                    createdAt: { $gte: oneYearAgo }
                });

                res.status(200).json({
                    success: true,
                    data: {
                        totalUsers,
                        totalDestinations,
                        lastYearUsers,
                        lastYearDestinations
                    }
                });
            } catch (error) {
                res.status(500).json({
                    success: false,
                    message: "Failed to fetch stats"
                });
            }
        });


        app.delete("/api/delete-destinations/:id", verifyToken, async (req, res) => {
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

        app.post("/api/destinations", verifyToken, async (req, res) => {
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


        app.post("/api/ai/recommend",verifyToken, async (req, res) => {
            try {
                const { currentCategory, preferredRegion } = req.body;

                if (!process.env.GEMINI_API_KEY) {
                    return res.status(500).json({
                        success: false,
                        message: "Gemini API key is missing"
                    });
                }

                const prompt = `
      You are the core intelligence engine of Roam Mind Catalogs.
      Analyze the user's travel aesthetic: "${currentCategory}" and region preference: "${preferredRegion}".

      Based on this, output a JSON object containing database search parameters to fetch matched travel catalogs.
      Strictly respond with JSON in this format:
      {
          "searchCriteria": {
              "category": "${currentCategory.toLowerCase()}",
              "region": "${preferredRegion.toLowerCase()}"
          },
          "aiReasoning": "Brief explanation of why this specific ecosystem matches their profile."
      }
    `;
                const aiResponse = await ai.models.generateContent({
                    model: "gemini-3.5-flash",
                    contents: prompt,
                    config: {
                        responseMimeType: "application/json"
                    }
                });

                const responseText = aiResponse.text;

                const match = responseText.match(/\{[\s\S]*?\}/);

                if (!match) {
                    throw new Error("No valid JSON found");
                }

                const parsedConfig = JSON.parse(match[0]);

                const matchedDestinations = await destinationsCollection.find({
                    category: parsedConfig.searchCriteria.category.toLowerCase(),
                    region: parsedConfig.searchCriteria.region.toLowerCase()
                }).limit(3).toArray();

                res.status(200).json({
                    success: true,
                    reasoning: parsedConfig.aiReasoning,
                    data: matchedDestinations
                });

            } catch (error) {
                console.error("Gemini/DB Error:", error);

                if (error.status === 429) {
                    return res.status(429).json({
                        success: false,
                        message: "AI recommendations are temporarily unavailable because the daily AI quota has been reached. Please try again tomorrow."
                    });
                }

                res.status(500).json({
                    success: false,
                    message: "Something went wrong."
                });
            }
        });

        app.post("/api/ai/chat", verifyToken, async (req, res) => {
            try {
                const { message, history = [] } = req.body;

                if (!message) {
                    return res.status(400).json({
                        success: false,
                        message: "Message is required."
                    });
                }

                const prompt = `
You are Roam Mind AI.

You are a travel assistant inside the Roam Mind application.

You can:
- Answer travel questions.
- Help users navigate the website.
- Recommend destinations.
- Remember previous conversation.

Previous Conversation:

${history.map(item => `${item.role}: ${item.text}`).join("\n")}

User:
${message}

Reply naturally.

At the end, suggest exactly 3 follow-up questions.

Respond ONLY in JSON.

{
  "reply":"...",
  "suggestions":[
      "...",
      "...",
      "..."
  ]
}
`;

                const aiResponse = await ai.models.generateContent({
                    model: "gemini-3.5-flash",
                    contents: prompt,
                    config: {
                        responseMimeType: "application/json"
                    }
                });

                const responseText = aiResponse.text;

                const match = responseText.match(/\{[\s\S]*\}/);

                if (!match) {
                    throw new Error("Invalid JSON");
                }

                const result = JSON.parse(match[0]);

                res.json({
                    success: true,
                    reply: result.reply,
                    suggestions: result.suggestions
                });

            } catch (error) {

                console.error(error);

                if (error.status === 429) {
                    return res.status(429).json({
                        success: false,
                        message: "AI chat is temporarily unavailable due to the daily usage limit. Please try again tomorrow."
                    });
                }

                res.status(500).json({
                    success: false,
                    message: "Something went wrong."
                });

            }
        });





// run().catch(console.dir);

app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})

module.exports = app;