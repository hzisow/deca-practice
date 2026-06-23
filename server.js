const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/generate-roleplay', async (req, res) => {
  try {
    const { apiKey, instructionalArea } = req.body;
    if (!apiKey) return res.status(400).json({ error: 'API key required' });

    const client = new Anthropic({ apiKey });
    const msg = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `Generate a DECA Principles of Finance (PFN) roleplay scenario for the instructional area: "${instructionalArea}".

Return ONLY valid JSON with this exact structure:
{
  "event": "PRINCIPLES OF FINANCE",
  "instructionalArea": "${instructionalArea}",
  "performanceIndicators": ["PI 1 text", "PI 2 text", "PI 3 text", "PI 4 text"],
  "situation": "You are to assume the role of...",
  "businessName": "Name of business",
  "businessDescription": "Brief description of the business context",
  "yourRole": "Your specific role title",
  "taskDescription": "The main task you need to accomplish",
  "details": ["Detail 1 about the situation", "Detail 2", "Detail 3"]
}

Requirements:
- All 4 performance indicators must be real DECA PIs from the "${instructionalArea}" instructional area
- The scenario must be realistic and appropriate for a high school business student
- Include specific numbers, names, and details to make it authentic
- The situation should require the participant to demonstrate all 4 PIs
- Follow official DECA roleplay format exactly`
      }]
    });

    const text = msg.content[0].text;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return res.status(500).json({ error: 'Failed to parse response' });
    res.json(JSON.parse(jsonMatch[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/grade-roleplay', async (req, res) => {
  try {
    const { apiKey, scenario, transcript } = req.body;
    if (!apiKey) return res.status(400).json({ error: 'API key required' });

    const client = new Anthropic({ apiKey });
    const msg = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `You are a DECA judge grading a Principles of Finance roleplay presentation.

SCENARIO:
${JSON.stringify(scenario)}

PARTICIPANT'S PRESENTATION TRANSCRIPT:
${transcript}

Grade this presentation. Return ONLY valid JSON:
{
  "performanceIndicators": [
    {"pi": "PI text", "score": 0-20, "feedback": "specific feedback"},
    {"pi": "PI text", "score": 0-20, "feedback": "specific feedback"},
    {"pi": "PI text", "score": 0-20, "feedback": "specific feedback"},
    {"pi": "PI text", "score": 0-20, "feedback": "specific feedback"}
  ],
  "twentyFirstCenturySkills": {
    "knowledgeAndUnderstanding": {"score": 0-10, "feedback": "feedback"},
    "thinkingAndOrganization": {"score": 0-10, "feedback": "feedback"},
    "communicationAndPresentation": {"score": 0-10, "feedback": "feedback"}
  },
  "totalScore": "X/130",
  "letterGrade": "A/B/C/D/F",
  "overallFeedback": "2-3 sentences of overall feedback",
  "strengths": ["strength 1", "strength 2"],
  "improvements": ["improvement 1", "improvement 2"]
}

Score honestly - most high school students score 50-90/130. Be specific in feedback.`
      }]
    });

    const text = msg.content[0].text;
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return res.status(500).json({ error: 'Failed to parse response' });
    res.json(JSON.parse(jsonMatch[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
