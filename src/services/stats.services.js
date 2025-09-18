import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

function getStartOfWeek(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
}

function percentChange(current, previous) {
    if (previous === 0) return current === 0 ? 0 : 100;
    return ((current - previous) / previous) * 100;
}

const statsServices = {
    async getAdminStats() {
        const now = new Date();
        const startOfThisWeek = getStartOfWeek(now);
        const startOfLastWeek = new Date(startOfThisWeek);
        startOfLastWeek.setDate(startOfThisWeek.getDate() - 7);

        const totalUsers = await prisma.user.count();
        const usersThisWeek = await prisma.user.count({ where: { createdAt: { gte: startOfThisWeek } } });
        const usersLastWeek = await prisma.user.count({ where: { createdAt: { gte: startOfLastWeek, lt: startOfThisWeek } } });
        const usersPercent = percentChange(usersThisWeek, usersLastWeek);

        const totalDrivers = await prisma.user.count({ where: { role: "DRIVER" } });
        const driversThisWeek = await prisma.user.count({ where: { role: "DRIVER", createdAt: { gte: startOfThisWeek } } });
        const driversLastWeek = await prisma.user.count({ where: { role: "DRIVER", createdAt: { gte: startOfLastWeek, lt: startOfThisWeek } } });
        const driversPercent = percentChange(driversThisWeek, driversLastWeek);

        const totalCustomers = await prisma.user.count({ where: { role: "CUSTOMER" } });
        const customersThisWeek = await prisma.user.count({ where: { role: "CUSTOMER", createdAt: { gte: startOfThisWeek } } });
        const customersLastWeek = await prisma.user.count({ where: { role: "CUSTOMER", createdAt: { gte: startOfLastWeek, lt: startOfThisWeek } } });
        const customersPercent = percentChange(customersThisWeek, customersLastWeek);

        const totalCompletedRides = await prisma.ride.count({ where: { status: "completed" } });

        return {
            users: {
                count: totalUsers,
                percentChangeFromLastWeek: usersPercent
            },
            drivers: {
                count: totalDrivers,
                percentChangeFromLastWeek: driversPercent
            },
            customers: {
                count: totalCustomers,
                percentChangeFromLastWeek: customersPercent
            },
            rides: {
                totalCompleted: totalCompletedRides
            }
        };
    }
};

export default statsServices;
