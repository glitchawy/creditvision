import { Router, type IRouter } from "express";
import healthRouter from "./health";
import queueRouter from "./queue";
import counterRouter from "./counter";

const router: IRouter = Router();

router.use(healthRouter);
router.use(queueRouter);
router.use(counterRouter);

export default router;
