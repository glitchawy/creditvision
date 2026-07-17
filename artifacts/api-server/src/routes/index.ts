import { Router, type IRouter } from "express";
import healthRouter from "./health";
import queueRouter from "./queue";
import counterRouter from "./counter";
import summarizeRouter from "./summarize";
import callSignalRouter from "./call-signal";
import knowledgeAskRouter from "./knowledge-ask";
import enrollmentVerificationsRouter from "./enrollment-verifications";
import adminAnalyticsRouter from "./admin-analytics";
import agentGoalsRouter from "./agent-goals";
import announcementsRouter from "./announcements";
import objectionHandlerRouter from "./objection-handler";
import callbacksRouter from "./callbacks";
import coachingRouter from "./coaching";
import emailCampaignRouter from "./email-campaign";
import campaignAnalysisRouter from "./campaign-analysis";

const router: IRouter = Router();

router.use(emailCampaignRouter);
router.use(campaignAnalysisRouter);
router.use(healthRouter);
router.use(queueRouter);
router.use(counterRouter);
router.use(summarizeRouter);
router.use(callSignalRouter);
router.use(knowledgeAskRouter);
router.use(enrollmentVerificationsRouter);
router.use(adminAnalyticsRouter);
router.use(agentGoalsRouter);
router.use(announcementsRouter);
router.use(objectionHandlerRouter);
router.use(callbacksRouter);
router.use(coachingRouter);

export default router;
