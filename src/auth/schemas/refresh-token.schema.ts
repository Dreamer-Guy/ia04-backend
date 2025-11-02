import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { User } from './user.schema';

@Schema({ timestamps: true })
export class RefreshToken extends Document {
    @Prop({ required: true })
    token: string;

    @Prop({ required: true, type: Date })
    expiresAt: Date;

    @Prop({ default: false })
    isRevoked: boolean;

    @Prop({ type: Types.ObjectId, ref: 'User', required: true })
    user: Types.ObjectId | User;
}

export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);