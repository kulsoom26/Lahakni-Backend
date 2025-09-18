import express from "express";
import { assignHTTPError, errorResponder, invalidPathHandler } from "../middleware/error.middleware.js";
import customerRouter from "./customer.routes.js";
import driverRouter from "./driver.router.js";
import adminRouter from "./admin.routes.js";
import userRouter from "./user.routes.js";

const router = express.Router();

router.use('/customer', customerRouter)
router.use('/driver', driverRouter) 
router.use('/admin', adminRouter)
router.use('/user', userRouter)


router.use(assignHTTPError);
router.use(errorResponder);
router.use(invalidPathHandler);

export default router;
