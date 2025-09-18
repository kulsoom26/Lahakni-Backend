import { dataResponse } from "../utils/response.js";
import authServices from "../services/auth.services.js";
import statsServices from "../services/stats.services.js";
import customerServices from "../services/customer.services.js";
import driverServices from "../services/driver.services.js";
import rideServices from "../services/ride.services.js";

const adminController = {
    async adminLogin(req, res, next) {
        const { email, password } = req.body;
        const user = await authServices.adminLogin(email, password);
        return res.status(200).send(dataResponse("Admin logged in successfully", user));
    },
    async getAdminStats(req, res, next) {
        const stats = await statsServices.getAdminStats();
        return res.status(200).send(dataResponse("Admin stats retrieved successfully", stats));
    },
    async getUnapprovedDrivers(req, res, next) {
        let { page = 1, limit = 10, search = "" } = req.query;
        page = Number(page) || 1;
        limit = Number(limit) || 10;
        search = typeof search === 'string' ? search : '';
        console.log("🚀 ~ getUnapprovedDrivers ~ search:", search)
        const drivers = await driverServices.getUnapprovedDrivers({ page, limit, search });
        return res.status(200).send(dataResponse("Unapproved drivers retrieved successfully", drivers));
    },
    async setDriverRejection(req, res, next) {
        const { driverId, isReject } = req.body;
        const driver = await driverServices.setDriverRejection(driverId, isReject);
        return res.status(200).send(dataResponse("Driver rejection set successfully", driver));
    },
    async setDriverApproval(req, res, next) {
        const { driverId, isApproved } = req.body;
        const driver = await driverServices.setDriverApproval(driverId, isApproved);
        return res.status(200).send(dataResponse("Driver approval set successfully", driver));
    },
    async getRideStats(req, res, next) {
        const { type } = req.query;
        const stats = await rideServices.getRideStats({ type });
        return res.status(200).send(dataResponse("Ride stats retrieved successfully", stats));
    },
    async getAllRides(req, res, next) {
        const { page = 1, limit = 10, search = "" } = req.query;
        const result = await rideServices.getAllRides({
            page: Number(page),
            limit: Number(limit),
            search: search || ""
        });
        return res.status(200).send(dataResponse("Rides fetched successfully", result));
    },
    async getRideById(req, res, next) {
        const { id } = req.params;
        const ride = await rideServices.getRideById(id);
        return res.status(200).send(dataResponse("Ride fetched successfully", ride));
    }
}
export default adminController;