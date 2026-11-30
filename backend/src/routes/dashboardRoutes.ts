import { Router } from "express";
import { getDashboard } from "../controllers/dashboardController";
import { wajibLogin } from "../middleware/wajibLogin";

// Dashboard & Laporan internal: wajib login
const router = Router();
router.use(wajibLogin);

router.get("/", getDashboard);

export default router;
