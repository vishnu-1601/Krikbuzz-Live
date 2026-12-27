import { GoogleGenAI, Type } from '@google/genai';
import { config } from '../config.js';

const MODEL = 'gemini-3.5-flash-lite';

let aiClient = null;
function getAI() {
  if (!config.geminiApiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: config.geminiApiKey });
  }
  return aiClient;
}

/**
 * M6(a): Non-blocking 1-line broadcast commentary using ONLY the single ball's data.
 */
export async function generateBallCommentary(ball) {
  const ai = getAI();
  const ballPayload = {
    over: ball.over_num,
    ballInOver: ball.ball_in_over,
    batter: ball.batter,
    bowler: ball.bowler,
    runsBat: ball.runs_bat,
    extras: ball.extras,
    extraType: ball.extra_type || null,
    isWicket: ball.is_wicket,
    wicketType: ball.wicket_type || null,
  };

  if (!ai) {
    return buildFallbackCommentary(ballPayload);
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `Write exactly ONE punchy cricket broadcast commentary sentence (max 18 words) describing ONLY this delivery. Do not invent match totals, weather, or anything not in the JSON.\n\nBall JSON: ${JSON.stringify(ballPayload)}`,
      config: {
        temperature: 0.6,
        maxOutputTokens: 60,
      },
    });
    const text = response.text?.trim().replace(/\s+/g, ' ');
    return text || buildFallbackCommentary(ballPayload);
  } catch (err) {
    console.warn('[gemini] Commentary generation failed, using fallback:', err.message);
    return buildFallbackCommentary(ballPayload);
  }
}

function buildFallbackCommentary(b) {
  if (b.isWicket) return `OUT! ${b.bowler} removes ${b.batter} (${b.wicketType || 'wicket'})!`;
  if (b.extraType === 'wide') return `Wide signaled as ${b.bowler} strays down the channel.`;
  if (b.extraType === 'noball') return `No-ball! ${b.bowler} oversteps and concedes an extra.`;
  if (b.runsBat === 6) return `MAXIMUM! ${b.batter} launches ${b.bowler} over the ropes for six!`;
  if (b.runsBat === 4) return `FOUR! ${b.batter} threads the gap off ${b.bowler}.`;
  if (b.runsBat === 0) return `Dot ball — ${b.bowler} keeps ${b.batter} quiet.`;
  return `${b.batter} works ${b.bowler} away for ${b.runsBat} run${b.runsBat === 1 ? '' : 's'}.`;
}

/**
 * M5: Moderate fan chat message before persisting/broadcasting.
 * Returns { allowed: boolean, reason: string }.
 */
export async function moderateChatMessage(message) {
  const ai = getAI();
  if (!ai) {
    // Minimal local safety fallback when GEMINI_API_KEY is not configured
    const blockedPattern = /\b(kill yourself|slur|hate|die)\b/i;
    if (blockedPattern.test(message)) {
      return { allowed: false, reason: 'Abusive or harmful language detected.' };
    }
    return { allowed: true, reason: 'OK' };
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `You are a live sports chat moderator. Evaluate whether the following fan chat message is safe to post. Block hate speech, slurs, harassment, threats, explicit sexual content, or severe profanity/abuse. Allow normal sports banter, excitement, and friendly rivalry.\n\nMessage: ${JSON.stringify(message)}`,
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            allowed: { type: Type.BOOLEAN },
            reason: { type: Type.STRING },
          },
          required: ['allowed', 'reason'],
        },
      },
    });

    const parsed = JSON.parse(response.text);
    return {
      allowed: Boolean(parsed.allowed),
      reason: String(parsed.reason || (parsed.allowed ? 'OK' : 'Message violates chat guidelines')),
    };
  } catch (err) {
    console.error('[gemini] Moderation failed:', err.message);
    return { allowed: false, reason: 'Moderation service temporarily unavailable' };
  }
}

/**
 * M6(b): "Ask the Match" — strictly grounded in authoritative DB state.
 * Refuses any query not supported by the provided match snapshot.
 */
export async function askMatchAI(question, matchSnapshot) {
  const ai = getAI();
  if (!ai) {
    return {
      answer:
        'AI assistant is not configured (missing GEMINI_API_KEY). Live match stats are visible on the scoreboard.',
      grounded: true,
    };
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `You are "Krikbuzz Ask the Match", a strictly factual cricket match assistant.
RULES:
1. Answer ONLY using the provided Match Snapshot JSON below.
2. NEVER guess, extrapolate, or use external cricket knowledge (no career stats, venue history, weather, future predictions, or off-field trivia).
3. If the question cannot be answered directly from the Match Snapshot JSON, politely refuse and state what data is missing (e.g., "I can only answer questions based on the live match data currently recorded in the database.").
4. Keep your answer concise (1-3 sentences).

Match Snapshot JSON:
${JSON.stringify(matchSnapshot)}

User Question: ${question}`,
      config: {
        temperature: 0.1,
        maxOutputTokens: 180,
      },
    });

    return {
      answer: response.text?.trim() || 'Unable to answer from the current match state.',
      grounded: true,
    };
  } catch (err) {
    console.warn('[gemini] askMatchAI failed, using grounded fallback:', err.message);
    return buildFallbackAskAnswer(question, matchSnapshot);
  }
}

function buildFallbackAskAnswer(question, matchSnapshot) {
  const sb = matchSnapshot?.scoreboard;
  if (!sb) {
    return { answer: 'Match data is currently unavailable.', grounded: true };
  }
  const q = question.toLowerCase();
  if (q.includes('world cup') || q.includes('weather') || q.includes('tomorrow') || q.includes('ipl')) {
    return {
      answer: 'I can only answer questions based on the live match data currently recorded in the database.',
      grounded: true,
    };
  }
  if (q.includes('wicket')) {
    const list = (matchSnapshot.wicketsSummary || [])
      .map((w) => `${w.batter} (${w.wicketType || 'out'}) b ${w.bowler}`)
      .join(', ');
    return {
      answer: list
        ? `${sb.wickets} wicket(s) have fallen: ${list}.`
        : `No wickets have fallen yet (${sb.teamBatting} ${sb.runs}/${sb.wickets} in ${sb.overs} overs).`,
      grounded: true,
    };
  }
  if (q.includes('top') || q.includes('scorer') || q.includes('runs')) {
    const top = [...(sb.batters || [])].sort((a, b) => b.runs - a.runs)[0];
    return {
      answer: top
        ? `Top scorer is ${top.name} with ${top.runs} runs (${top.balls} balls). Team score: ${sb.teamBatting} ${sb.runs}/${sb.wickets} (${sb.overs} ov, CRR ${sb.runRate}).`
        : `${sb.teamBatting} are ${sb.runs}/${sb.wickets} in ${sb.overs} overs.`,
      grounded: true,
    };
  }
  if (q.includes('score') || q.includes('rate') || q.includes('crr')) {
    return {
      answer: `${sb.teamBatting} are ${sb.runs}/${sb.wickets} in ${sb.overs} overs (CRR ${sb.runRate}).`,
      grounded: true,
    };
  }
  return {
    answer: `Based on live match data: ${sb.teamBatting} ${sb.runs}/${sb.wickets} in ${sb.overs} overs (CRR ${sb.runRate}). I can only answer questions supported by the recorded match snapshot.`,
    grounded: true,
  };
}

/**
 * Bonus Feature 1: Grounded AI Innings Summary using only persisted DB match & delivery data.
 */
export function buildFallbackInningsSummary(snapshot) {
  const sb = snapshot?.scoreboard;
  if (!sb || sb.legalBalls === 0 && (!snapshot.totalDeliveries || snapshot.totalDeliveries === 0)) {
    return {
      summary: 'No deliveries have been recorded yet for this innings.',
      highlights: [],
      grounded: true,
    };
  }

  const topBatter = [...(sb.batters || [])].sort((a, b) => b.runs - a.runs)[0];
  const topBowler = [...(sb.bowlers || [])].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
  )[0];

  const highlights = [];
  if (topBatter && topBatter.runs > 0) {
    highlights.push(
      `Top scorer: ${topBatter.name} with ${topBatter.runs} runs (${topBatter.balls} balls, ${topBatter.fours}x4, ${topBatter.sixes}x6).`
    );
  }
  if (topBowler && (topBowler.wickets > 0 || topBowler.legalBalls > 0)) {
    highlights.push(
      `Bowling leader: ${topBowler.name} with ${topBowler.wickets}/${topBowler.runsConceded} in ${topBowler.overs} overs.`
    );
  }
  if (snapshot.wicketsSummary?.length > 0) {
    const lastWicket = snapshot.wicketsSummary[snapshot.wicketsSummary.length - 1];
    highlights.push(
      `Key breakthrough: ${lastWicket.batter} dismissed (${lastWicket.wicketType || 'out'}) by ${lastWicket.bowler} at ${lastWicket.over} ov.`
    );
  } else if (snapshot.boundariesCount > 0) {
    highlights.push(`Boundary count: ${snapshot.boundariesCount} boundaries scored in the innings.`);
  }

  const targetNote = sb.targetRuns ? ` Target set/chased: ${sb.targetRuns}.` : '';
  const summary = `${sb.teamBatting} posted ${sb.runs}/${sb.wickets} in ${sb.overs} overs (CRR ${sb.runRate}) against ${sb.teamBowling}.${targetNote}`;

  return {
    summary,
    highlights: highlights.slice(0, 3),
    grounded: true,
  };
}

export async function generateInningsSummary(snapshot) {
  const sb = snapshot?.scoreboard;
  if (!sb || (sb.legalBalls === 0 && (!snapshot.totalDeliveries || snapshot.totalDeliveries === 0))) {
    return buildFallbackInningsSummary(snapshot);
  }

  const ai = getAI();
  if (!ai) {
    return buildFallbackInningsSummary(snapshot);
  }

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: `You are a factual cricket match analyst. Summarize this innings using ONLY the provided Match Snapshot JSON.
RULES:
1. Never invent scores, player names, wickets, or events not present in the JSON.
2. Provide a concise 1-2 sentence overview ("summary") and up to 3 short factual bullet highlights ("highlights") covering score, top batting/bowling performances, and key turning points.

Match Snapshot JSON:
${JSON.stringify(snapshot)}`,
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            highlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['summary', 'highlights'],
        },
      },
    });

    const parsed = JSON.parse(response.text);
    if (!parsed?.summary) {
      return buildFallbackInningsSummary(snapshot);
    }
    return {
      summary: String(parsed.summary).trim(),
      highlights: Array.isArray(parsed.highlights)
        ? parsed.highlights.slice(0, 3).map((h) => String(h).trim())
        : [],
      grounded: true,
    };
  } catch (err) {
    console.warn('[gemini] generateInningsSummary failed, using fallback:', err.message);
    return buildFallbackInningsSummary(snapshot);
  }
}
