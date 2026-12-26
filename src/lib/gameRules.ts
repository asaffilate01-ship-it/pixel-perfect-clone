export type GameRule = {
  name: string;
  players: string;
  goal: string;
  steps: string[];
  scoring: string;
};

export const GAME_RULES: Record<string, GameRule> = {
  "tic-tac-toe": {
    "name": "Sports grid battle (Tic-Tac-Toe)",
    "players": "Solo vs CPU or two players on one device",
    "goal": "Claim three grid squares in a row.",
    "steps": [
      "Choose Football, Cricket or NBA and a difficulty.",
      "Choose a square and name an athlete who meets both criteria.",
      "A correct answer claims that square. A wrong answer or pass gives the opponent the turn.",
      "A full board without a line, or twelve consecutive turns without a claimed square, is a draw."
    ],
    "scoring": "Board line wins. The starting grid uses its published questions; the selected level changes CPU tactics and fresh-grid generation. Practice battles are not global ranked results."
  },
  "connect-four": {
    "name": "Connect Four",
    "players": "Solo vs CPU or two players on one device",
    "goal": "Connect four tokens horizontally, vertically or diagonally.",
    "steps": [
      "Choose CPU strength and timed or untimed practice, or select same-device play.",
      "Select an open column and answer the sports prompt.",
      "A correct answer drops your token; a miss or pass gives the rival the turn.",
      "The first line of four wins. A full board without a line is a draw."
    ],
    "scoring": "Board position decides the match. Same-device criteria are human-checked; no ranked or account XP is granted. Optional device saves restore completed moves for seven days."
  },
  "quiz-ludo": {
    "name": "Quiz Ludo",
    "players": "2–4 on one device; online rooms with host entitlement",
    "goal": "Race four tokens home in shared-device practice.",
    "steps": [
      "Choose each player's sport. Local prompts are human-checked, not difficulty-calibrated.",
      "A correct first attempt earns 6 and an extra turn after a legal move; with a hint it earns 5.",
      "A 6 can enter a token. Choose a legal token; movement may finish at home.",
      "Capture rival tokens only on unprotected shared-track squares. Misses and passes earn zero movement.",
      "Existing online arcade rooms use a single-counter variant. The gated private race arena supports full-token cross-device play."
    ],
    "scoring": "First to bring all four local tokens home wins. A local race draws at 600 completed turns; optional device saves retain earned token moves. Local play earns no account XP. Existing Pro membership is required to host Ludo."
  },
  "quiz-snakes-ladders": {
    "name": "Quiz Snakes & Ladders",
    "players": "2–4 same-device or online players",
    "goal": "Reach square 100 first.",
    "steps": [
      "Choose each player's sport. Local prompts are human-checked.",
      "Correct first attempt moves 6; correct after a hint moves 5.",
      "Ladders lift you up; snakes take you down. Misses and passes move zero.",
      "In local practice, a first-attempt six grants another turn unless the game ends."
    ],
    "scoring": "First to 100 wins. A local race draws at 600 completed turns; optional device saves retain the board. Local play earns no account XP; online questions are server-checked when available."
  },
  "sports-mastermind": {
    "name": "Sports Mastermind",
    "players": "2–4 same-device or online players; existing Pro host",
    "goal": "Score the most points across two timed rounds.",
    "steps": [
      "Each player chooses a sport for their first three-minute turn.",
      "On one device, each player starts their own timer when ready. The second round cycles through the saved sport pool.",
      "Answer, have the table mark the answer in local play, or pass.",
      "Optional device saves restore completed actions; a running timer continues while away.",
      "In online rooms only the active player can submit."
    ],
    "scoring": "100 local points per correct answer. Fewer passes break ties; equal tiebreakers share the place. Local turns allow up to 180 answers and award no account XP."
  },
  "higher-lower": {
    "name": "Higher, Same or Lower",
    "players": "Solo",
    "goal": "Build your best comparison streak.",
    "steps": [
      "Choose a difficulty, wait for the comparison set, and start a local practice run.",
      "Read the common statistic and the first athlete's value.",
      "Choose Higher, Same or Lower for the second athlete.",
      "The value is revealed; continue to the next comparison.",
      "Three mistakes or the end of the comparison set finishes the run.",
      "Optional device checkpoints preserve the exact comparison set, including the last revealed answer."
    ],
    "scoring": "Correct choices build a streak; question difficulty and consecutive correct choices affect local points."
  },
  "crossword-quiz": {
    name: "Sports Crossword",
    players: "Solo",
    goal: "Complete every Across and Down answer.",
    steps: [
      "Match each clue number to its numbered starting square.",
      "Type one letter per square.",
      "Crossing answers share letters.",
      "Tap a clue to select its word. Type letters, use arrows to move, or press Enter at a crossing to switch direction.",
      "Use at most one hint per clue, then check the grid.",
    ],
    scoring: "Each correct letter earns 100 points; each hint costs 150 points. Optional device checkpoints preserve the exact practice puzzle and hint deductions.",
  },
  territory: {
    "name": "Territory",
    "players": "Solo versus rival zones",
    "goal": "Claim ten of the nineteen zones before the rival.",
    "steps": [
      "Choose any unclaimed zone.",
      "Answer correctly to claim it.",
      "A miss or pass gives that zone to the rival.",
      "The first side to hold ten zones wins."
    ],
    "scoring": "The captured zone count decides the match. Optional device saves restore completed board moves only. A run stops neutrally after 1,000 completed questions if still unfinished."
  },
  "sports-501": {
    name: "Sports 501",
    players: "Solo",
    goal: "Reduce 501 to exactly zero and finish on a double.",
    steps: [
      "Choose a dart and difficulty for each question in a three-question visit.",
      "Harder questions create larger dart scores, up to 180.",
      "Wrong answers score nothing.",
      "A single-point setup dart is available whenever more than two points remain. Use it to leave a legal double.",
      "A bust restores the start-of-visit score. Finish exactly on double 1–20 or bullseye 50.",
    ],
    scoring: "Complete the checkout in as few questions as possible. This board shows remaining points and visit score. Optional device saves restore completed board moves only. A run stops neutrally after 1,000 completed questions if still unfinished.",
  },
  connections: {
    name: "Sports Connections",
    players: "Solo",
    goal: "Find four groups of four connected sports terms.",
    steps: [
      "Select four tiles that share a precise link.",
      "Submit the group.",
      "Correct groups lock in and reveal their connection.",
      "Four mistakes end the puzzle. You can optionally save and resume your exact puzzle on this device.",
    ],
    scoring: "Solve all four groups with as few mistakes as possible.",
  },
  "draft-xi": {
    "name": "Draft XI · Five-player challenge",
    "players": "Solo",
    "goal": "Sign all five displayed athletes.",
    "steps": [
      "Choose an unsigned athlete.",
      "Answer the sports question.",
      "Correct answers sign the athlete; incorrect answers leave the slot available.",
      "Repeat until all five are signed."
    ],
    "scoring": "Five signed athletes completes this practice challenge. No transfer fee or actual team draft is involved. Optional device saves restore completed board moves only. A run stops neutrally after 1,000 completed questions if still unfinished."
  },
  bingo: {
    name: "Sports Bingo",
    players: "Solo",
    goal: "Complete a horizontal, vertical or diagonal line.",
    steps: [
      "Choose a bingo square.",
      "Answer its question.",
      "Correct answers stamp the square.",
      "Plan the shortest route to a complete line.",
    ],
    scoring: "Complete a line quickly with the fewest misses. Optional device saves restore completed board moves only. A run stops neutrally after 1,000 completed questions if still unfinished.",
  },
  "category-tower": {
    "name": "Category Tower",
    "players": "Solo",
    "goal": "Reach level eight before losing all three lives.",
    "steps": [
      "Choose a question difficulty.",
      "Answer a question to climb one level.",
      "A miss or pass costs one life.",
      "Eight correct answers wins; zero lives ends the run."
    ],
    "scoring": "The number of completed levels is the match result. Optional device saves restore completed board moves only. A run stops neutrally after 1,000 completed questions if still unfinished."
  },
  "stat-cards": {
    "name": "Stat Cards",
    "players": "Solo",
    "goal": "Collect ten question cards before losing both lives.",
    "steps": [
      "Choose a question difficulty.",
      "Select Challenge next card.",
      "A correct answer earns a card; a wrong answer costs one life.",
      "Collect ten cards to win."
    ],
    "scoring": "Ten cards wins. Two misses end the deck; this is a quiz-card challenge, not the Higher or Lower comparison game. Optional device saves restore completed board moves only. A run stops neutrally after 1,000 completed questions if still unfinished."
  },
  "daily-nine": {
    "name": "Daily 9",
    "players": "Solo · guest practice or signed-in saved attempts",
    "goal": "Fill nine squares with athletes matching both clues.",
    "steps": [
      "Choose a supported sport: Football, Cricket or NBA.",
      "Open a square and read the row and column criteria.",
      "Submit an athlete name; the server checks the match.",
      "Complete the grid and review your result."
    ],
    "scoring": "Saved signed-in daily attempts use server scoring; guest practice is not a saved ranked result."
  },
  "endless-grid": {
    "name": "Endless grids",
    "players": "Solo · sign-in required",
    "goal": "Solve additional verified grids.",
    "steps": [
      "Choose a supported sport and difficulty.",
      "Generate or open an available grid.",
      "Match both criteria for each square.",
      "Finish before generating another."
    ],
    "scoring": "Server-checked saved attempts; actual availability depends on the verified grid pool."
  },
  "clue-ladder": {
    "name": "Clue Ladder",
    "players": "Solo",
    "goal": "Identify the athlete from progressively revealed clues.",
    "steps": [
      "Choose a sport and open the available puzzle.",
      "Read the first clue and make a guess.",
      "Reveal another clue if necessary.",
      "Check the result after guessing."
    ],
    "scoring": "Earlier correct guesses earn more points when a verified puzzle is available."
  },
  "local-tic-tac-toe": {
    "name": "Same-device Tic-Tac-Toe",
    "players": "Two players · one device",
    "goal": "Claim three squares in a row.",
    "steps": [
      "Choose Tic-Tac-Toe, a sport and two player names.",
      "Choose an empty square and answer the displayed sport criterion.",
      "The other player judges the answer. Correct claims the square; miss or pass ends the turn.",
      "Three in a row wins; use Rematch for another round.",
      "Optionally save completed moves on this device, then reopen the same game to resume."
    ],
    "scoring": "Human-checked local board only; no account XP or rating."
  },
  "final-call": {
    name:"Final Call",players:"Solo or two on one device",goal:"Name five champions.",
    steps:["Choose a league or a mixed draw.","Pick from two, three or four answers, or type on Expert.","Share the finished solo draw to challenge a friend."],
    scoring:"100 per correct answer. Local XP only. Challenge scores are self-reported."
  },
  "rare-honour": {
    name:"Rare Honour",players:"Solo or two on one device",goal:"Find the winners with the fewest titles in the period shown.",
    steps:["Check the competition and years.","Select or type a winner.","Review the best answers after both turns."],
    scoring:"100 for a least frequent champion. Each additional title costs 20 down to 20. Misses earn zero."
  },
  "oche-rush": {
    name:"Oche Rush",players:"Solo, pass & play or live duel",goal:"Answer sports questions to earn darts.",
    steps:["Choose a competition and difficulty.","Answer correctly, then aim for the called bed.","For checkout practice, finish on a double or inner bull in three darts."],
    scoring:"Quiz Darts awards answer and dart points plus 30 for the target. Live duels award 50 for a correct answer and another 50 for a valid checkout. Checkout practice awards 100 per finish."
  },
  "podium-picks": {
    name: "Podium Picks",
    players: "Solo · Free · Unranked",
    goal: "Find champions with the fewest titles across three tournaments.",
    steps: [
      "Play today's UTC draw, a previous day from the archive or a random practice game.",
      "Select three teams that won during the editions shown.",
      "Star one pick for double points and lock in to see the winning years."
    ],
    scoring: "One title earns 30 points, two earn 20, three or more earn 10. Misses score zero. Daily progress stays in this browser."
  },
  "kit-pairs": {
    "name": "Kit Pairs",
    "players": "Solo or two on one device",
    "goal": "Match the football kit pairs.",
    "steps": [
      "Open the practice game.",
      "Turn over two cards and look for a pair.",
      "Keep matching pairs until the board is complete."
    ],
    "scoring": "Local practice only. Offline use requires the practice assets to be cached first."
  },
  "score-school": {
    "name": "Score School",
    "players": "Solo",
    "goal": "Practise sport-specific scoring drills.",
    "steps": [
      "Open the practice game.",
      "Choose cricket, basketball or darts.",
      "Complete the three drills in the pack and review feedback."
    ],
    "scoring": "Local practice only. Offline use requires the practice assets to be cached first."
  },
  "private-arena": {
    "name": "Private arena",
    "players": "2–4 · account and enabled backend required",
    "goal": "Play a private, unranked match with friends.",
    "steps": [
      "Check the private arena's availability.",
      "Choose a supported game and create or join a private room.",
      "Confirm every seat is ready before starting.",
      "Follow the server's turn, board or grid timer and final result."
    ],
    "scoring": "Server-confirmed private results only; no global rating, prizes or automatic partner rewards."
  },
};
