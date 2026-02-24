const express = require('express');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const router = express.Router();

// Load PI data
const piData = require(path.join(__dirname, '..', 'data', 'performance-indicators.json'));

// Helper to get API client
function getClient(req) {
  const apiKey = req.headers['x-api-key'] || process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('No API key provided. Set ANTHROPIC_API_KEY environment variable or provide a key in the UI.');
  }
  return new Anthropic({ apiKey });
}

// Check if server has API key
router.get('/check-key', (req, res) => {
  res.json({ hasKey: !!process.env.ANTHROPIC_API_KEY });
});

// Get performance indicators data
router.get('/performance-indicators', (req, res) => {
  res.json(piData);
});

// Generate a roleplay scenario
router.post('/generate-roleplay', async (req, res) => {
  try {
    const client = getClient(req);
    const { instructionalArea } = req.body;

    // Pick an instructional area (random or specified)
    let selectedArea = null;
    let selectedTierName = null;
    const eligibleAreas = [];

    for (const [tierKey, tier] of Object.entries(piData.tiers)) {
      for (const [areaKey, area] of Object.entries(tier.instructionalAreas)) {
        if (area.performanceIndicators.length >= 4) {
          eligibleAreas.push({ tierKey, tierName: tier.name, areaKey, area });
        }
      }
    }

    if (instructionalArea) {
      const found = eligibleAreas.find(a => a.areaKey === instructionalArea);
      if (found) {
        selectedArea = found.area;
        selectedTierName = found.tierName;
      }
    }

    if (!selectedArea) {
      const rand = eligibleAreas[Math.floor(Math.random() * eligibleAreas.length)];
      selectedArea = rand.area;
      selectedTierName = rand.tierName;
    }

    // Pick 4 random PIs from the selected area
    const shuffled = [...selectedArea.performanceIndicators].sort(() => Math.random() - 0.5);
    const selectedPIs = shuffled.slice(0, 4);

    const piTexts = selectedPIs.map(pi => pi.text);

    const prompt = `You are a DECA competitive events writer. Generate a realistic DECA Principles of Finance roleplay scenario that follows the EXACT official DECA format.

INSTRUCTIONAL AREA: ${selectedArea.name}
PERFORMANCE INDICATORS (all 4 must be naturally addressed in the scenario):
1. ${piTexts[0]}
2. ${piTexts[1]}
3. ${piTexts[2]}
4. ${piTexts[3]}

Generate a scenario following this EXACT format:

EVENT SITUATION:
[Write the full event situation here. It must start with "You are to assume the role of..." and assign the participant a specific finance-related role (e.g., financial advisor, bank teller, accountant, insurance agent, etc.) at a named company/organization. Then describe the specific situation and the judge's role (e.g., client, manager, customer). Include the business context and what needs to be addressed. End with instructions like "The [judge's role] will begin the role-play by greeting you and asking to hear your [analysis/recommendations/etc]. After you have provided the information and answered the [judge's role]'s questions, the [judge's role] will end the role-play by thanking you for your work."]

Requirements:
- The scenario must be realistic and appropriate for first-year DECA members
- The scenario should naturally require addressing all 4 performance indicators
- Include a specific named business/organization
- Assign the judge a specific role (client, manager, customer, etc.)
- The scenario should be 2-3 paragraphs
- Use professional business language
- Do NOT include the performance indicators in the situation text itself
- Do NOT include any headers or labels in your response - just the pure situation text starting with "You are to assume the role of..."

Respond with ONLY the event situation text, nothing else.`;

    const message = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }]
    });

    const situation = message.content[0].text.trim();

    // Generate an event code
    const eventCode = `PFI-${String(Math.floor(Math.random() * 900) + 100)}`;

    res.json({
      eventCode,
      instructionalArea: selectedArea.name,
      performanceIndicators: piTexts,
      situation,
      twentyFirstCenturySkills: piData.twentyFirstCenturySkills
    });
  } catch (e) {
    console.error('Generate roleplay error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

// Grade a presentation
router.post('/grade-presentation', async (req, res) => {
  try {
    const client = getClient(req);
    const { roleplay, response, timeUsed } = req.body;

    if (!response || response.trim().length === 0) {
      return res.json({
        overallScore: 0,
        piScore: 0,
        skillsScore: 0,
        presentationScore: 0,
        overallFeedback: 'No response was provided. To receive a score, you need to type your presentation response addressing the performance indicators and event situation.',
        piBreakdown: roleplay.performanceIndicators.map(pi => ({
          indicator: pi,
          score: 0,
          feedback: 'Not addressed - no response provided.'
        })),
        improvements: 'Start by reading the event situation carefully and planning how to address each performance indicator. Structure your response with a clear introduction, address each PI, and conclude professionally.'
      });
    }

    const prompt = `You are an experienced DECA competition judge evaluating a Principles of Finance roleplay presentation. Grade the following presentation strictly but fairly using the official DECA evaluation criteria.

EVENT DETAILS:
- Instructional Area: ${roleplay.instructionalArea}
- Performance Indicators:
  1. ${roleplay.performanceIndicators[0]}
  2. ${roleplay.performanceIndicators[1]}
  3. ${roleplay.performanceIndicators[2]}
  4. ${roleplay.performanceIndicators[3]}

EVENT SITUATION:
${roleplay.situation}

PARTICIPANT'S RESPONSE:
${response}

TIME USED: ${Math.floor(timeUsed / 60)} minutes ${timeUsed % 60} seconds out of 10 minutes

Grade this presentation and respond in EXACTLY this JSON format (no markdown, no code blocks, just raw JSON):
{
  "overallScore": <number 0-100>,
  "piScore": <number 0-50, based on how well all 4 PIs were addressed>,
  "skillsScore": <number 0-30, based on 21st century skills: critical thinking, communication, problem solving, creativity>,
  "presentationScore": <number 0-20, based on professionalism, organization, and clarity>,
  "overallFeedback": "<2-3 paragraph overall evaluation>",
  "piBreakdown": [
    {
      "indicator": "${roleplay.performanceIndicators[0]}",
      "score": <number 0-12>,
      "feedback": "<specific feedback on how this PI was addressed>"
    },
    {
      "indicator": "${roleplay.performanceIndicators[1]}",
      "score": <number 0-12>,
      "feedback": "<specific feedback>"
    },
    {
      "indicator": "${roleplay.performanceIndicators[2]}",
      "score": <number 0-12>,
      "feedback": "<specific feedback>"
    },
    {
      "indicator": "${roleplay.performanceIndicators[3]}",
      "score": <number 0-12>,
      "feedback": "<specific feedback>"
    }
  ],
  "improvements": "<specific, actionable suggestions for improvement in 2-3 paragraphs>"
}

Grading guidelines:
- Be realistic and strict like a real DECA judge
- Each PI is worth up to 12.5 points (50 total for all 4)
- A score of 70+ should mean the response is good
- A score of 85+ should mean the response is excellent
- Deduct points if PIs are not explicitly addressed or only vaguely mentioned
- Consider the depth of knowledge demonstrated
- Evaluate whether the response is practical and relevant to the situation
- Consider professionalism and business communication quality
- The piScore should approximately equal the sum of individual PI scores (capped at 50)
- Ensure overallScore = piScore + skillsScore + presentationScore`;

    const message = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2048,
      messages: [{ role: 'user', content: prompt }]
    });

    let resultText = message.content[0].text.trim();

    // Remove any markdown code blocks if present
    resultText = resultText.replace(/^```json?\s*\n?/i, '').replace(/\n?```\s*$/i, '');

    const results = JSON.parse(resultText);
    res.json(results);
  } catch (e) {
    console.error('Grade presentation error:', e.message);
    res.status(500).json({ error: e.message });
  }
});

module.exports = router;
