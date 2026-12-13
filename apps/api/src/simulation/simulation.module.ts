import { Module } from '@nestjs/common';
import { SimulationController } from './simulation.controller.js';
import { SimulationService } from './simulation.service.js';

/** Isolated on purpose: imports no sharing, device, number or report modules. */
@Module({
  controllers: [SimulationController],
  providers: [SimulationService],
})
export class SimulationModule {}
