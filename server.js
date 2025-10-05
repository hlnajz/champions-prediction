const express = require("express");
const fetch = (...args) => import("node-fetch").then(({default: fetch})=>fetch(...args));
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const LIVESCORE_KEY = "f3XIoWQtOQUXkbnR";
const LIVESCORE_SECRET = "UZbcCeq2GB4ULey0iwJHsAbhq5eKgCCb";

// Fetch scheduled matches from LiveScore
async function getScheduledMatches() {
    const url = `https://livescore-api.com/api-client/matches/scheduled.json?key=${LIVESCORE_KEY}&secret=${LIVESCORE_SECRET}`;
    const res = await fetch(url);
    const data = await res.json();
    if(!data.success) throw new Error("Failed to fetch scheduled matches");
    return data.data.match || [];
}

// Endpoint to get matches for dropdown
app.get("/api/matches", async (req,res)=>{
    try {
        const matches = await getScheduledMatches();
        const today = new Date();
        // Filter upcoming matches only
        const upcoming = matches.filter(m=>{
            const matchDate = new Date(m.added);
            return matchDate >= today;
        }).map(m=>({
            id: m.id,
            utcDate: m.added,
            homeTeam: {id: m.home.id, name: m.home.name, logo: m.home.logo},
            awayTeam: {id: m.away.id, name: m.away.name, logo: m.away.logo}
        }));
        res.json({matches: upcoming});
    } catch(e) {
        res.status(500).json({error:e.message});
    }
});

// Prediction endpoint
app.get("/api/predict", async (req,res)=>{
    const match_id = req.query.match_id;
    if(!match_id) return res.status(400).json({error:"match_id required"});
    try {
        const matches = await getScheduledMatches();
        const match = matches.find(m=>m.id==match_id);
        if(!match) return res.status(404).json({error:"Match not found"});
        if(new Date(match.added) < new Date()) return res.status(400).json({error:"Match already started"});

        const home = match.home;
        const away = match.away;

        // Use real stats if available, else fallback to 0
        const teamA = {
            squadValue: match.home.squadValue || 0,
            squadRating: match.home.squadRating || 0,
            injuries: match.home.injuries || 0,
            coachRating: match.home.coachRating || 0,
            last3Wins: match.home.last3Wins || 0,
            goals: match.home.goals || 0,
            assists: match.home.assists || 0,
            stadiumHome: 2,
            goalkeeperRating: match.home.goalkeeperRating || 0
        };

        const teamB = {
            squadValue: match.away.squadValue || 0,
            squadRating: match.away.squadRating || 0,
            injuries: match.away.injuries || 0,
            coachRating: match.away.coachRating || 0,
            last3Wins: match.away.last3Wins || 0,
            goals: match.away.goals || 0,
            assists: match.away.assists || 0,
            stadiumHome: 0,
            goalkeeperRating: match.away.goalkeeperRating || 0
        };

        // Calculate points
        let aPoints=0, bPoints=0;
        aPoints += teamA.squadValue>teamB.squadValue?3:0;
        bPoints += teamB.squadValue>teamA.squadValue?3:0;

        aPoints += teamA.squadRating>teamB.squadRating?3:0;
        bPoints += teamB.squadRating>teamA.squadRating?3:0;

        aPoints += teamA.injuries<teamB.injuries?2:0;
        bPoints += teamB.injuries<teamA.injuries?2:0;

        aPoints += teamA.coachRating>teamB.coachRating?2:0;
        bPoints += teamB.coachRating>teamA.coachRating?2:0;

        aPoints += teamA.last3Wins>teamB.last3Wins?3:0;
        bPoints += teamB.last3Wins>teamA.last3Wins?3:0;

        aPoints += teamA.goals>teamB.goals?2:0;
        bPoints += teamB.goals>teamA.goals?2:0;

        aPoints += teamA.assists>teamB.assists?2:0;
        bPoints += teamB.assists>teamA.assists?2:0;

        aPoints += teamA.stadiumHome;
        bPoints += teamB.stadiumHome;

        aPoints += teamA.goalkeeperRating>teamB.goalkeeperRating?2:0;
        bPoints += teamB.goalkeeperRating>teamA.goalkeeperRating?2:0;

        res.json({
            match:{id:match.id,utcDate:match.added},
            home:{id:home.id,name:home.name,logo:home.logo,metrics:teamA},
            away:{id:away.id,name:away.name,logo:away.logo,metrics:teamB},
            aPoints,
            bPoints
        });

    } catch(e){
        res.status(500).json({error:e.message});
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT,()=>console.log("Server running on http://localhost:"+PORT));
