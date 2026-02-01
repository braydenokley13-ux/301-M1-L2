/**
 * Game Engine - Core game logic for The Curve Room 2.0
 * Handles payroll calculations, curve scoring, and claim codes
 */

/**
 * DecisionEngine - Manages strategic decisions with branching consequences
 * Replaces payroll slider with meaningful choices
 */
class DecisionEngine {
    constructor(teamData) {
        this.team = teamData;
        this.decisions = [null, null, null, null, null]; // Decision ID per year
        this.activeFlags = new Set(); // Unlocked flags
        this.pathScores = { winNow: 0, rebuild: 0, hybrid: 0 };
    }

    /**
     * Get available decisions for a year (not locked by flags)
     * @param {number} year - Year (1-5)
     * @returns {Array} Available decisions
     */
    getAvailableDecisions(year) {
        if (!this.team.decisions || !this.team.decisions[year.toString()]) {
            return [];
        }

        const allDecisions = this.team.decisions[year.toString()];
        return allDecisions.filter(d => {
            // Check if any lock flag is active
            return !d.flags.lock.some(f => this.activeFlags.has(f));
        });
    }

    /**
     * Get all decisions for a year (including locked ones)
     * @param {number} year - Year (1-5)
     * @returns {Array} All decisions
     */
    getAllDecisions(year) {
        if (!this.team.decisions || !this.team.decisions[year.toString()]) {
            return [];
        }
        return this.team.decisions[year.toString()];
    }

    /**
     * Apply a decision for a year
     * @param {number} year - Year (1-5)
     * @param {string} decisionId - Decision ID
     */
    applyDecision(year, decisionId) {
        const decision = this.findDecision(year, decisionId);
        if (!decision) return null;

        this.decisions[year - 1] = decisionId;

        // Update active flags
        decision.flags.lock.forEach(f => this.activeFlags.add(f));
        decision.flags.unlock.forEach(f => this.activeFlags.add(f));

        // Track path preference
        Object.keys(decision.pathWeights).forEach(path => {
            this.pathScores[path] += decision.pathWeights[path];
        });

        return decision;
    }

    /**
     * Find a decision by ID and year
     * @param {number} year - Year (1-5)
     * @param {string} decisionId - Decision ID
     * @returns {Object} Decision object
     */
    findDecision(year, decisionId) {
        const allDecisions = this.getAllDecisions(year);
        return allDecisions.find(d => d.id === decisionId);
    }

    /**
     * Get the current decision for a year
     * @param {number} year - Year (1-5)
     * @returns {Object} Current decision or null
     */
    getCurrentDecision(year) {
        const decisionId = this.decisions[year - 1];
        if (!decisionId) return null;
        return this.findDecision(year, decisionId);
    }

    /**
     * Get payroll curve based on decisions
     * @returns {Array} Payroll percentages for each year
     */
    getPayrollCurve() {
        return this.decisions.map((decisionId, index) => {
            const year = index + 1;
            const decision = this.getCurrentDecision(year);
            return decision ? decision.payrollPercentage : 50;
        });
    }

    /**
     * Determine the path (strategy) based on accumulated path scores
     * @returns {string} 'winNow', 'rebuild', or 'hybrid'
     */
    determinePath() {
        const scores = this.pathScores;
        const maxScore = Math.max(scores.winNow, scores.rebuild, scores.hybrid);

        // Handle ties by preferring hybrid
        if (scores.hybrid === maxScore && scores.hybrid > Math.min(scores.winNow, scores.rebuild)) {
            return 'hybrid';
        }
        if (scores.winNow === maxScore && scores.winNow > scores.rebuild) {
            return 'winNow';
        }
        if (scores.rebuild === maxScore) {
            return 'rebuild';
        }

        // Default
        return 'hybrid';
    }

    /**
     * Check if a decision was locked by a flag
     * @param {number} year - Year (1-5)
     * @param {string} decisionId - Decision ID
     * @returns {Array} Array of flags that lock this decision
     */
    getLockedByFlags(year, decisionId) {
        const decision = this.findDecision(year, decisionId);
        if (!decision) return [];
        return decision.flags.lock.filter(f => this.activeFlags.has(f));
    }

    /**
     * Reset the engine
     */
    reset() {
        this.decisions = [null, null, null, null, null];
        this.activeFlags.clear();
        this.pathScores = { winNow: 0, rebuild: 0, hybrid: 0 };
    }

    /**
     * Get all active flags
     * @returns {Array} Active flag names
     */
    getActiveFlags() {
        return Array.from(this.activeFlags);
    }

    /**
     * Get decision strategy object for a year and decision
     * @param {number} year - Year (1-5)
     * @param {string} decisionId - Decision ID
     * @returns {Object} Strategy object with tag, baseline, flavor
     */
    getDecisionStrategy(year, decisionId) {
        const decision = this.findDecision(year, decisionId);
        return decision?.strategy || null;
    }

    /**
     * Get payroll curve with strategy metadata
     * Includes both values and strategy tags
     * @returns {Array} Array of objects with payroll and strategy info
     */
    getPayrollCurveWithStrategy() {
        return this.decisions.map((decisionId, index) => {
            const year = index + 1;
            const decision = this.getCurrentDecision(year);
            if (decision && decision.strategy) {
                return {
                    year: year,
                    payroll: decision.payrollPercentage,
                    strategy: decision.strategy.tag,
                    flavor: decision.strategy.flavor,
                    baseline: decision.strategy.baseline
                };
            }
            return {
                year: year,
                payroll: 50,
                strategy: null,
                flavor: null,
                baseline: null
            };
        });
    }
}

const GameEngine = {
    // Game state
    state: {
        currentTeam: null,
        currentYear: 1,
        payrollDecisions: [50, 50, 50, 50, 50], // Default 50% for each year (slider mode)
        decisionEngine: null, // For teams with decision mechanics
        healthScore: 50,
        isGameComplete: false,
        gameMode: 'slider' // 'slider' or 'decisions'
    },

    // Claim Code Constants - Path-specific codes
    CLAIM_CODES: {
        GOLD: {
            winNow: { code: 'CURVE-301-CHAMPION', xp: 250 },
            rebuild: { code: 'CURVE-301-ARCHITECT', xp: 250 },
            hybrid: { code: 'CURVE-301-STRATEGIST', xp: 250 }
        },
        SILVER: {
            winNow: { code: 'CURVE-301-CONTENDER', xp: 175 },
            rebuild: { code: 'CURVE-301-BUILDER', xp: 175 },
            hybrid: { code: 'CURVE-301-NEGOTIATOR', xp: 175 }
        },
        BRONZE: {
            winNow: { code: 'CURVE-301-SPENDER', xp: 125 },
            rebuild: { code: 'CURVE-301-DEVELOPER', xp: 125 },
            hybrid: { code: 'CURVE-301-BALANCED', xp: 125 }
        }
    },

    // Phase information for each year
    PHASES: {
        1: { name: 'Build Phase', description: 'Start conservative. Build cap flexibility for the future.' },
        2: { name: 'Build Phase', description: 'Continue developing. Add strategic pieces.' },
        3: { name: 'Peak Phase', description: 'Your window is open! Spend aggressively to compete.' },
        4: { name: 'Transition Phase', description: 'Begin planning ahead. Balance competing and rebuilding.' },
        5: { name: 'Reset Phase', description: 'Prepare for the next cycle. Reduce payroll for flexibility.' }
    },

    /**
     * Initialize a new game with the selected team
     * @param {Object} teamData - Team data from DataLoader
     */
    initGame(teamData) {
        const hasDecisions = teamData.decisions && Object.keys(teamData.decisions).length > 0;
        const gameMode = hasDecisions ? 'decisions' : 'slider';

        this.state = {
            currentTeam: teamData,
            currentYear: 1,
            payrollDecisions: [
                teamData.startingPayroll,
                teamData.startingPayroll,
                teamData.startingPayroll,
                teamData.startingPayroll,
                teamData.startingPayroll
            ],
            decisionEngine: hasDecisions ? new DecisionEngine(teamData) : null,
            healthScore: 50,
            isGameComplete: false,
            gameMode: gameMode
        };
        this.calculateHealthScore();
        return this.state;
    },

    /**
     * Set payroll for a specific year (slider mode)
     * @param {number} year - Year (1-5)
     * @param {number} payrollPercent - Payroll as percentage of cap (0-100)
     */
    setPayroll(year, payrollPercent) {
        if (year >= 1 && year <= 5) {
            this.state.payrollDecisions[year - 1] = payrollPercent;
            this.calculateHealthScore();
        }
        return this.state;
    },

    /**
     * Apply a decision for a year (decision mode)
     * @param {number} year - Year (1-5)
     * @param {string} decisionId - Decision ID
     */
    applyDecision(year, decisionId) {
        if (!this.state.decisionEngine) return null;

        const decision = this.state.decisionEngine.applyDecision(year, decisionId);
        if (decision) {
            // Update payroll decisions from DecisionEngine
            const curve = this.state.decisionEngine.getPayrollCurve();
            this.state.payrollDecisions = curve;
            this.calculateHealthScore();
        }
        return decision;
    },

    /**
     * Get available decisions for a year
     * @param {number} year - Year (1-5)
     * @returns {Array} Available decisions
     */
    getAvailableDecisions(year) {
        if (!this.state.decisionEngine) return [];
        return this.state.decisionEngine.getAvailableDecisions(year);
    },

    /**
     * Get all decisions for a year (including locked ones)
     * @param {number} year - Year (1-5)
     * @returns {Array} All decisions
     */
    getAllDecisions(year) {
        if (!this.state.decisionEngine) return [];
        return this.state.decisionEngine.getAllDecisions(year);
    },

    /**
     * Get the current decision for a year
     * @param {number} year - Year (1-5)
     * @returns {Object} Current decision
     */
    getCurrentDecision(year) {
        if (!this.state.decisionEngine) return null;
        return this.state.decisionEngine.getCurrentDecision(year);
    },

    /**
     * Get the determined path
     * @returns {string} 'winNow', 'rebuild', or 'hybrid'
     */
    getDeterminedPath() {
        if (!this.state.decisionEngine) return null;
        return this.state.decisionEngine.determinePath();
    },

    /**
     * Get payroll for a specific year
     * @param {number} year - Year (1-5)
     * @returns {number} Payroll percentage
     */
    getPayroll(year) {
        return this.state.payrollDecisions[year - 1];
    },

    /**
     * Get the hint/tip for the current year and team
     * @param {number} year - Year (1-5)
     * @returns {string} Hint text
     */
    getYearHint(year) {
        if (this.state.currentTeam && this.state.currentTeam.phaseHints) {
            return this.state.currentTeam.phaseHints[year.toString()];
        }
        return this.PHASES[year].description;
    },

    /**
     * Get phase info for a year
     * @param {number} year - Year (1-5)
     * @returns {Object} Phase name and description
     */
    getPhaseInfo(year) {
        return this.PHASES[year];
    },

    /**
     * Calculate the League Health score based on curve shape
     * Overhauled scoring system with league-aware logic
     * For slider mode: compares to ideal curve with flexibility for over-cap spending
     * For decision mode: uses path-specific scoring
     */
    calculateHealthScore() {
        const userCurve = this.state.payrollDecisions;
        const idealCurve = this.state.currentTeam ? this.state.currentTeam.idealCurve : [60, 75, 100, 80, 60];
        const team = this.state.currentTeam;
        const league = team ? team.league : 'NBA';
        const hasNoCap = team ? team.hasNoCap : false;

        let totalScore = 0;

        if (this.state.gameMode === 'decisions' && this.state.decisionEngine) {
            // Path-based scoring
            const path = this.state.decisionEngine.determinePath();
            totalScore = this.scoreByPath(path, userCurve);
        } else {
            // Overhauled slider-based scoring
            totalScore = this.calculateSliderScore(userCurve, idealCurve, league, hasNoCap);
        }

        // Apply league-specific modifiers
        totalScore = this.applyLeagueModifiers(totalScore, userCurve, league, hasNoCap);

        // Ensure score is in range
        this.state.healthScore = Math.min(100, Math.max(0, totalScore));
        return this.state.healthScore;
    },

    /**
     * Calculate score for slider mode with overhauled logic
     * @param {Array} userCurve - User's payroll curve
     * @param {Array} idealCurve - Ideal payroll curve
     * @param {string} league - League name
     * @param {boolean} hasNoCap - Whether league has no cap
     * @returns {number} Base score
     */
    calculateSliderScore(userCurve, idealCurve, league, hasNoCap) {
        let score = 0;

        // 1. Curve Shape Matching (40 points max)
        let shapeScore = 0;
        for (let i = 0; i < 5; i++) {
            const diff = Math.abs(userCurve[i] - idealCurve[i]);
            if (diff <= 5) shapeScore += 8;
            else if (diff <= 10) shapeScore += 7;
            else if (diff <= 15) shapeScore += 5;
            else if (diff <= 25) shapeScore += 3;
            else if (diff <= 40) shapeScore += 1;
        }
        score += shapeScore;

        // 2. Strategic Curve Analysis (25 points max)
        const curveVariance = this.calculateVariance(userCurve);
        const idealVariance = this.calculateVariance(idealCurve);

        // Reward dynamic curves (not flat)
        if (curveVariance >= 100) score += 10;
        else if (curveVariance >= 50) score += 5;
        else score -= 5; // Penalty for flat curves

        // Peak alignment bonus
        const userPeakIndex = userCurve.indexOf(Math.max(...userCurve));
        const idealPeakIndex = idealCurve.indexOf(Math.max(...idealCurve));
        if (userPeakIndex === idealPeakIndex) score += 8;
        else if (Math.abs(userPeakIndex - idealPeakIndex) === 1) score += 4;

        // Valley alignment (reset timing)
        const userValleyIndex = userCurve.indexOf(Math.min(...userCurve));
        const idealValleyIndex = idealCurve.indexOf(Math.min(...idealCurve));
        if (userValleyIndex === idealValleyIndex) score += 7;
        else if (Math.abs(userValleyIndex - idealValleyIndex) === 1) score += 3;

        // 3. Spending Strategy (20 points max)
        const userAvg = userCurve.reduce((a, b) => a + b, 0) / 5;
        const idealAvg = idealCurve.reduce((a, b) => a + b, 0) / 5;
        const avgDiff = Math.abs(userAvg - idealAvg);

        if (avgDiff <= 5) score += 12;
        else if (avgDiff <= 10) score += 9;
        else if (avgDiff <= 15) score += 6;
        else if (avgDiff <= 25) score += 3;

        // Reward aggressive spending when ideal calls for it (for teams that should go big)
        const idealMax = Math.max(...idealCurve);
        const userMax = Math.max(...userCurve);
        if (idealMax >= 100 && userMax >= 95) score += 8;
        else if (idealMax >= 100 && userMax >= 85) score += 4;

        // 4. Trend Analysis (15 points max)
        const trend = this.analyzeCurveTrend(userCurve);
        const idealTrend = this.analyzeCurveTrend(idealCurve);

        if (trend.type === idealTrend.type) score += 10;
        if (Math.abs(trend.change - idealTrend.change) < 15) score += 5;

        return score;
    },

    /**
     * Analyze curve trend
     * @param {Array} curve - Payroll curve
     * @returns {Object} Trend info
     */
    analyzeCurveTrend(curve) {
        const firstHalf = (curve[0] + curve[1]) / 2;
        const middle = curve[2];
        const secondHalf = (curve[3] + curve[4]) / 2;

        let type;
        if (middle > firstHalf && middle > secondHalf) {
            type = 'peak_middle'; // Build to peak then decline
        } else if (firstHalf > secondHalf + 10) {
            type = 'front_loaded'; // Win-now taper
        } else if (secondHalf > firstHalf + 10) {
            type = 'back_loaded'; // Rebuild ramp-up
        } else {
            type = 'steady';
        }

        return {
            type,
            change: Math.max(...curve) - Math.min(...curve),
            peak: Math.max(...curve),
            valley: Math.min(...curve)
        };
    },

    /**
     * Apply league-specific scoring modifiers
     * @param {number} baseScore - Base score
     * @param {Array} userCurve - User's payroll curve
     * @param {string} league - League name
     * @param {boolean} hasNoCap - Whether league has no cap
     * @returns {number} Modified score
     */
    applyLeagueModifiers(baseScore, userCurve, league, hasNoCap) {
        let score = baseScore;

        if (hasNoCap || league === 'MLB') {
            // MLB: No cap, encourage strategic luxury tax decisions
            // Reward going over "100%" (luxury tax threshold) when it makes sense
            const overTaxYears = userCurve.filter(p => p > 100).length;
            const peakSpending = Math.max(...userCurve);

            // Bonus for strategic over-tax spending (not penalized!)
            if (overTaxYears > 0 && overTaxYears <= 3) {
                score += overTaxYears * 3; // Reward focused championship pushes
            }

            // Reward going big during peak years
            if (peakSpending >= 120) score += 5;
            if (peakSpending >= 130) score += 3;

            // Slight penalty only for ALWAYS being over tax (no reset)
            if (overTaxYears === 5) score -= 8;
        } else {
            // NBA/NFL: Hard cap leagues
            // Reward efficient spending within cap constraints
            const overCapYears = userCurve.filter(p => p > 100).length;

            // Allow going over luxury tax (up to 140%) but with awareness
            if (overCapYears > 0 && overCapYears <= 2) {
                // Strategic luxury tax usage is fine
                score += 2;
            } else if (overCapYears >= 4) {
                // Constant luxury tax is unsustainable
                score -= 5;
            }

            // Bonus for staying competitive (above floor)
            const belowFloorYears = userCurve.filter(p => p < 50).length;
            if (belowFloorYears === 0) score += 3;
        }

        return score;
    },

    /**
     * Calculate score based on strategic path
     * Overhauled to support over-cap spending and nuanced scoring
     * @param {string} path - 'winNow', 'rebuild', or 'hybrid'
     * @param {Array} curve - Payroll curve
     * @returns {number} Score
     */
    scoreByPath(path, curve) {
        let score = 0;
        const team = this.state.currentTeam;
        const hasNoCap = team ? team.hasNoCap : false;
        const league = team ? team.league : 'NBA';

        // Adjust thresholds based on league
        const aggressiveThreshold = hasNoCap ? 100 : 85;
        const moderateThreshold = hasNoCap ? 85 : 75;
        const conservativeThreshold = hasNoCap ? 70 : 65;

        if (path === 'winNow') {
            // Win-Now: Aggressive early spending, strategic taper
            const early = curve.slice(0, 3);
            const late = curve.slice(3, 5);

            // Early years - reward aggressive spending
            early.forEach(p => {
                if (p >= aggressiveThreshold + 20) score += 18; // Going big in no-cap leagues
                else if (p >= aggressiveThreshold) score += 15;
                else if (p >= moderateThreshold) score += 10;
                else if (p >= conservativeThreshold) score += 5;
            });

            // Late years - reward smart tapering
            late.forEach(p => {
                if (p <= conservativeThreshold) score += 12;
                else if (p <= moderateThreshold) score += 8;
                else if (p <= aggressiveThreshold) score += 4;
            });

            // Curve shape bonuses
            const peakYear = curve.indexOf(Math.max(...curve));
            if (peakYear <= 2) score += 6; // Peak should be early

            const decline = curve[0] - curve[4];
            if (decline >= 20) score += 5; // Clear front-loaded pattern

            // Diversity bonus (not just flat high spending)
            if (new Set(curve).size >= 4) score += 6;

        } else if (path === 'rebuild') {
            // Rebuild: Patient early, aggressive late
            const early = curve.slice(0, 3);
            const late = curve.slice(3, 5);

            // Early years - reward patience
            early.forEach(p => {
                if (p <= conservativeThreshold) score += 15;
                else if (p <= moderateThreshold) score += 10;
                else if (p <= aggressiveThreshold) score += 5;
            });

            // Late years - reward building up
            late.forEach(p => {
                if (p >= aggressiveThreshold + 20) score += 14; // Going big when ready
                else if (p >= aggressiveThreshold) score += 12;
                else if (p >= moderateThreshold) score += 8;
                else if (p >= conservativeThreshold) score += 4;
            });

            // Curve shape bonuses
            const peakYear = curve.indexOf(Math.max(...curve));
            if (peakYear >= 3) score += 6; // Peak should be late

            const rise = curve[4] - curve[0];
            if (rise >= 20) score += 5; // Clear back-loaded pattern

            // Diversity bonus
            if (new Set(curve).size >= 4) score += 6;

        } else {
            // Hybrid: Balanced, sustained competitiveness
            const targetRange = hasNoCap ? [80, 100] : [70, 85];
            let steadyCount = 0;

            curve.forEach(p => {
                if (p >= targetRange[0] && p <= targetRange[1]) {
                    score += 15;
                    steadyCount++;
                } else if (p >= targetRange[0] - 10 && p <= targetRange[1] + 10) {
                    score += 10;
                } else if (p >= targetRange[0] - 20 && p <= targetRange[1] + 20) {
                    score += 5;
                }
            });

            // Consistency bonus
            if (steadyCount >= 4) score += 12;
            else if (steadyCount >= 3) score += 8;

            // Low variance is good for hybrid
            const variance = this.calculateVariance(curve);
            if (variance < 100) score += 6;
            if (variance < 50) score += 4;
        }

        // League-specific path bonuses
        if (hasNoCap && path === 'winNow') {
            // MLB win-now teams should go big
            const peakSpending = Math.max(...curve);
            if (peakSpending >= 130) score += 5;
        }

        return Math.min(100, Math.max(0, score));
    },

    /**
     * Calculate variance of an array
     * @param {Array<number>} arr - Array of numbers
     * @returns {number} Variance
     */
    calculateVariance(arr) {
        const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
        const squaredDiffs = arr.map(x => Math.pow(x - mean, 2));
        return squaredDiffs.reduce((a, b) => a + b, 0) / arr.length;
    },

    /**
     * Get the user's payroll curve
     * @returns {Array<number>} Payroll decisions
     */
    getUserCurve() {
        return [...this.state.payrollDecisions];
    },

    /**
     * Get the ideal curve for comparison
     * @returns {Array<number>} Ideal payroll curve
     */
    getIdealCurve() {
        return this.state.currentTeam ? [...this.state.currentTeam.idealCurve] : [60, 75, 100, 80, 60];
    },

    /**
     * Move to next year
     * @returns {number} New current year
     */
    nextYear() {
        if (this.state.currentYear < 5) {
            this.state.currentYear++;
        }
        return this.state.currentYear;
    },

    /**
     * Move to previous year
     * @returns {number} New current year
     */
    previousYear() {
        if (this.state.currentYear > 1) {
            this.state.currentYear--;
        }
        return this.state.currentYear;
    },

    /**
     * Go to a specific year
     * @param {number} year - Year to go to (1-5)
     * @returns {number} Current year
     */
    goToYear(year) {
        if (year >= 1 && year <= 5) {
            this.state.currentYear = year;
        }
        return this.state.currentYear;
    },

    /**
     * Complete the game and get results
     * @returns {Object} Game results
     */
    finishGame() {
        this.state.isGameComplete = true;
        this.calculateHealthScore();

        const score = this.state.healthScore;
        let claimCode = null;
        let tier = null;
        let xp = 0;
        let feedback = '';
        let path = null;

        // Determine path and tier
        if (this.state.gameMode === 'decisions' && this.state.decisionEngine) {
            path = this.state.decisionEngine.determinePath();
        }

        // Determine claim code tier based on score
        if (score >= 85) {
            tier = 'GOLD';
            xp = 250;

            if (path) {
                // Path-specific gold tier codes
                claimCode = this.CLAIM_CODES.GOLD[path].code;
                const pathFeedback = {
                    winNow: 'Champion-caliber execution! You maximized your window perfectly.',
                    rebuild: 'Architect-level planning! You built for sustainable success.',
                    hybrid: 'Strategist excellence! You balanced competing and building brilliantly.'
                };
                feedback = `Outstanding! ${pathFeedback[path]}`;
            } else {
                // Slider mode (legacy)
                claimCode = 'CURVE-301-GOLD';
                feedback = 'Outstanding! You mastered the payroll curve rhythm perfectly.';
            }
        } else if (score >= 70) {
            tier = 'SILVER';
            xp = 175;

            if (path) {
                // Path-specific silver tier codes
                claimCode = this.CLAIM_CODES.SILVER[path].code;
                const pathFeedback = {
                    winNow: 'Good win-now execution. Fine-tune your timing for gold!',
                    rebuild: 'Solid rebuild strategy. A bit more patience could be elite!',
                    hybrid: 'Nice balance! Small adjustments for perfection.'
                };
                feedback = `Great job! ${pathFeedback[path]}`;
            } else {
                claimCode = 'CURVE-301-SILVER';
                feedback = 'Great job! You understood the Build-Peak-Reset cycle well.';
            }
        } else if (score >= 55) {
            tier = 'BRONZE';
            xp = 125;

            if (path) {
                // Path-specific bronze tier codes
                claimCode = this.CLAIM_CODES.BRONZE[path].code;
                const pathFeedback = {
                    winNow: 'Good start on win-now strategy. Refine your peak timing!',
                    rebuild: 'Decent rebuild foundation. Build more consistently!',
                    hybrid: 'Fair attempt at balance. Try again for better results!'
                };
                feedback = `Good effort! ${pathFeedback[path]}`;
            } else {
                claimCode = 'CURVE-301-BRONZE';
                feedback = 'Good effort! You grasped the basics of payroll management.';
            }
        } else {
            claimCode = null;
            tier = null;
            xp = 0;
            if (path) {
                feedback = `Your ${path} strategy needs refinement. Try again to improve!`;
            } else {
                feedback = 'Your payroll curve was too flat or poorly timed. Try again!';
            }
        }

        return {
            score: score,
            claimCode: claimCode,
            tier: tier,
            xp: xp,
            feedback: feedback,
            path: path,
            userCurve: this.getUserCurve(),
            idealCurve: this.getIdealCurve(),
            teamName: this.state.currentTeam ? this.state.currentTeam.name : 'Unknown Team'
        };
    },

    /**
     * Reset the game state
     */
    resetGame() {
        this.state = {
            currentTeam: null,
            currentYear: 1,
            payrollDecisions: [50, 50, 50, 50, 50],
            decisionEngine: null,
            healthScore: 50,
            isGameComplete: false,
            gameMode: 'slider'
        };
    },

    /**
     * Get current game state
     * @returns {Object} Current state
     */
    getState() {
        return { ...this.state };
    },

    /**
     * Convert payroll percentage to dollar amount
     * Overhauled to handle no-cap leagues (MLB) and over-cap spending
     * @param {number} percent - Payroll percentage (0-200 for no-cap leagues)
     * @returns {number} Dollar amount in millions
     */
    percentToMillions(percent) {
        if (!this.state.currentTeam) return 0;
        const team = this.state.currentTeam;

        if (team.hasNoCap) {
            // MLB: Use luxury tax as reference point (100% = luxury tax threshold)
            const luxuryTax = team.luxuryTax;
            // 0% = 40% of luxury tax, 100% = luxury tax, 150% = 150% of luxury tax
            const minPayroll = luxuryTax * 0.4;
            const range = luxuryTax * 1.2; // Allow up to 160% of luxury tax
            return Math.round(minPayroll + (percent / 100) * range);
        } else {
            // NBA/NFL: Hard cap with luxury tax
            const cap = team.salaryCap;
            // 0% = 40% of cap, 100% = cap, 140% = luxury tax territory
            const minPayroll = cap * 0.4;
            const maxPayroll = cap * 1.6; // Allow spending up to 160% of cap
            const range = maxPayroll - minPayroll;
            return Math.round(minPayroll + (percent / 100) * range);
        }
    },

    /**
     * Format dollar amount as string
     * @param {number} millions - Amount in millions
     * @returns {string} Formatted string
     */
    formatMoney(millions) {
        return `$${millions}M`;
    },

    /**
     * Get strategy info for a decision
     * @param {number} year - Year (1-5)
     * @param {string} decisionId - Decision ID
     * @returns {Object} Strategy object or null
     */
    getDecisionStrategy(year, decisionId) {
        if (!this.state.decisionEngine) return null;
        return this.state.decisionEngine.getDecisionStrategy(year, decisionId);
    },

    /**
     * Get payroll curve with strategy metadata
     * @returns {Array} Array of objects with year, payroll, strategy info
     */
    getPayrollCurveWithStrategy() {
        if (!this.state.decisionEngine) return null;
        return this.state.decisionEngine.getPayrollCurveWithStrategy();
    },

    /**
     * Get payroll curve statistics
     * @returns {Object} Stats including avg, max, min payroll percentages
     */
    getPayrollCurveStats() {
        const curve = this.state.payrollDecisions;
        const filledCurve = curve.filter(v => v !== null && v !== undefined);

        if (filledCurve.length === 0) {
            return { avg: 0, max: 0, min: 0 };
        }

        const avg = Math.round(filledCurve.reduce((a, b) => a + b, 0) / filledCurve.length);
        const max = Math.max(...filledCurve);
        const min = Math.min(...filledCurve);

        return { avg, max, min };
    },

    /**
     * Get recommended path curves for comparison
     * @returns {Object} Recommended curves for winNow, hybrid, rebuild
     */
    getRecommendedPaths() {
        if (!this.state.currentTeam || !this.state.currentTeam.idealCurve) {
            return {
                winNow: [85, 95, 100, 70, 60],
                hybrid: [75, 75, 75, 75, 75],
                rebuild: [50, 60, 80, 95, 85]
            };
        }

        // Use team's ideal curve as one of the recommendations
        return {
            winNow: [85, 95, 100, 70, 60],
            hybrid: this.state.currentTeam.idealCurve,
            rebuild: [50, 60, 80, 95, 85]
        };
    },

    /**
     * Validate decision consistency
     * Checks if payrollPercentage matches strategy baseline
     * @returns {Array} Array of validation errors
     */
    validateDecisionConsistency() {
        const errors = [];
        if (!this.state.decisionEngine) return errors;

        const curveWithStrategy = this.getPayrollCurveWithStrategy();

        curveWithStrategy.forEach(item => {
            if (item.strategy && item.payroll !== item.baseline) {
                errors.push({
                    year: item.year,
                    message: `Year ${item.year}: Payroll ${item.payroll}% doesn't match baseline ${item.baseline}%`,
                    severity: 'warning'
                });
            }
        });

        return errors;
    },

    /**
     * Get luxury tax threshold as percentage
     * @returns {number} Luxury tax as % of cap (100 for no-cap leagues)
     */
    getLuxuryTaxPercent() {
        if (!this.state.currentTeam) return 120;
        const team = this.state.currentTeam;

        if (team.hasNoCap) {
            // For MLB: luxury tax IS the reference point (100%)
            return 100;
        }

        const cap = team.salaryCap;
        const tax = team.luxuryTax;
        return Math.round((tax / cap) * 100);
    },

    /**
     * Get minimum payroll threshold as percentage
     * @returns {number} Minimum payroll as % of cap/reference
     */
    getMinPayrollPercent() {
        return 40; // League minimum floor ~40% of reference
    },

    /**
     * Get maximum payroll percentage allowed
     * @returns {number} Max payroll as % of cap/reference
     */
    getMaxPayrollPercent() {
        if (!this.state.currentTeam) return 140;
        return this.state.currentTeam.hasNoCap ? 160 : 140;
    },

    /**
     * Check if team has no salary cap (like MLB)
     * @returns {boolean} True if no cap
     */
    hasNoCap() {
        return this.state.currentTeam ? this.state.currentTeam.hasNoCap : false;
    },

    /**
     * Get the reference value for payroll (cap or luxury tax for no-cap leagues)
     * @returns {number} Reference value in millions
     */
    getPayrollReference() {
        if (!this.state.currentTeam) return 100;
        const team = this.state.currentTeam;
        return team.hasNoCap ? team.luxuryTax : team.salaryCap;
    },

    /**
     * Get strategy color for a given payroll value at a year index
     * Returns hex color based on the strategy tag of the decision at that year
     * @param {number} yearIndex - 0-based year index
     * @returns {string} Hex color string
     */
    getStrategyColorForYear(yearIndex) {
        const STRATEGY_COLORS = {
            SPEND_HEAVY: '#ff4444',
            COMPETITIVE: '#ff9800',
            MODERATE: '#4caf50',
            REBUILD: '#1976d2'
        };

        if (!this.state.decisionEngine) return '#1a73e8';
        const decision = this.state.decisionEngine.getCurrentDecision(yearIndex + 1);
        if (decision && decision.strategy) {
            return STRATEGY_COLORS[decision.strategy.tag] || '#1a73e8';
        }
        return '#1a73e8';
    },

    /**
     * Get all strategy colors for the current curve
     * @returns {Array<string>} Array of hex color strings for each year
     */
    getStrategyCurveColors() {
        return [0, 1, 2, 3, 4].map(i => this.getStrategyColorForYear(i));
    },

    /**
     * Get spending path trend description
     * @returns {Object} Trend info with direction, description, and emoji
     */
    getSpendingTrend() {
        const curve = this.state.payrollDecisions;
        const firstHalf = (curve[0] + curve[1]) / 2;
        const secondHalf = (curve[3] + curve[4]) / 2;
        const diff = firstHalf - secondHalf;

        if (diff > 15) {
            return { direction: 'declining', description: 'Front-loaded spending (Win-Now taper)', icon: 'trending_down' };
        } else if (diff < -15) {
            return { direction: 'rising', description: 'Back-loaded spending (Rebuild ramp-up)', icon: 'trending_up' };
        } else {
            return { direction: 'steady', description: 'Balanced spending throughout', icon: 'trending_flat' };
        }
    },

    /**
     * Validate path coherence
     * Ensures the chosen path has appropriate decisions
     * Overhauled to support over-cap spending and no-cap leagues
     * @returns {Object} Validation result with isCoherent flag and messages
     */
    validatePathCoherence() {
        if (!this.state.decisionEngine) {
            return { isCoherent: true, messages: [] };
        }

        const path = this.getDeterminedPath();
        const curveWithStrategy = this.getPayrollCurveWithStrategy();
        const messages = [];
        let isCoherent = true;
        const hasNoCap = this.hasNoCap();
        const maxPayroll = this.getMaxPayrollPercent();
        const minPayroll = this.getMinPayrollPercent();

        // Count strategy types
        const strategyCounts = {
            SPEND_HEAVY: 0,
            COMPETITIVE: 0,
            MODERATE: 0,
            REBUILD: 0
        };

        curveWithStrategy.forEach(item => {
            if (item.strategy) {
                strategyCounts[item.strategy]++;
            }
        });

        // Path-specific validation (relaxed for no-cap leagues)
        if (path === 'winNow') {
            // Win-Now should have aggressive spending early
            const earlySpendHeavy = curveWithStrategy.slice(0, 3)
                .filter(item => item.strategy === 'SPEND_HEAVY').length;

            if (earlySpendHeavy < 1) {
                isCoherent = false;
                messages.push('Win-Now path should have at least 1 SPEND_HEAVY decision in Years 1-3');
            }
        } else if (path === 'rebuild') {
            // Rebuild should have patience early
            const earlyRebuild = curveWithStrategy.slice(0, 3)
                .filter(item => item.strategy === 'REBUILD' || item.strategy === 'MODERATE').length;

            if (earlyRebuild < 1) {
                isCoherent = false;
                messages.push('Rebuild path should have at least 1 REBUILD/MODERATE decision in Years 1-3');
            }
        }
        // Hybrid is flexible - no strict requirements

        // Check payroll stays within valid range (more permissive now)
        curveWithStrategy.forEach(item => {
            if (item.payroll < minPayroll) {
                messages.push(`Year ${item.year}: Payroll ${item.payroll}% is below minimum (${minPayroll}%)`);
            }
            if (item.payroll > maxPayroll) {
                // Just a warning for over-max, not an error
                messages.push(`Year ${item.year}: Payroll ${item.payroll}% is above typical maximum (${maxPayroll}%)`);
            }
        });

        // Add league context
        if (hasNoCap) {
            messages.push('Note: This league has no salary cap. Spending is only limited by luxury tax consequences.');
        }

        return { isCoherent, messages, strategyCounts };
    }
};

// Make available globally
window.GameEngine = GameEngine;
window.DecisionEngine = DecisionEngine;
