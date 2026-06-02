import { Router, type IRouter } from "express";
import healthRouter from "./health";
import queueRouter from "./queue";
import counterRouter from "./counter";
import summarizeRouter from "./summarize";
import callSignalRouter from "./call-signal";

const router: IRouter = Router();

router.use(healthRouter);
router.use(queueRouter);
router.use(counterRouter);
router.use(summarizeRouter);
router.use(callSignalRouter);

export default router;
